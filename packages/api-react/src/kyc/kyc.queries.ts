import type {
  GetCurrentKycVerificationQueryResponse,
  KycClient,
} from "@template/api-client/kyc";
import { kycOperations } from "@template/api-client/kyc";
import { getQueryOptions } from "../query-client/get-query-options";
import { kycKeys } from "./kyc.keys";

export type KycPollingPolicy = Readonly<{
  intervalMs: number;
  maxPolls: number;
}>;

/** About two minutes before the page falls back to manual refresh. */
export const defaultKycPollingPolicy: KycPollingPolicy = Object.freeze({
  intervalMs: 3_000,
  maxPolls: 40,
});

export function isTransientKycStatus(status: string | undefined): boolean {
  return status === "Pending" || status === "InProgress";
}

export function shouldAutomaticallyPollKycVerification(
  verification: GetCurrentKycVerificationQueryResponse | undefined,
): boolean {
  return Boolean(
    verification &&
    !verification.isVerified &&
    isTransientKycStatus(verification.status),
  );
}

export type KycPollingSession = Readonly<{
  active: () => boolean;
  automaticPolls: () => number;
  exhausted: (
    verification: GetCurrentKycVerificationQueryResponse | undefined,
  ) => boolean;
  recordAutomaticPoll: () => boolean;
  reset: () => void;
  stop: () => void;
}>;

/** A page-local budget that counts only automatic timer-triggered refetches. */
export function createKycPollingSession(
  policy: KycPollingPolicy = defaultKycPollingPolicy,
): KycPollingSession {
  let automaticPolls = 0;
  let active = true;
  return {
    active: () => active,
    automaticPolls: () => automaticPolls,
    exhausted: (verification) =>
      shouldAutomaticallyPollKycVerification(verification) &&
      automaticPolls >= policy.maxPolls,
    recordAutomaticPoll: () => {
      if (!active || automaticPolls >= policy.maxPolls) return false;
      automaticPolls += 1;
      return true;
    },
    reset: () => {
      active = true;
      automaticPolls = 0;
    },
    stop: () => {
      active = false;
    },
  };
}

export const currentKycVerificationQueryOptions = (client: KycClient) =>
  getQueryOptions(kycOperations.getCurrentKycVerification, {
    queryKey: kycKeys.current(),
    queryFn: ({ signal }) => client.getCurrentKycVerification({ signal }),
    staleTime: 0,
  });

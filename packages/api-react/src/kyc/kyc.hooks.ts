"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useReducer } from "react";
import { useApiClient } from "../query-client/api-provider";
import { startKycVerificationMutationOptions } from "./kyc.mutations";
import {
  createKycPollingSession,
  currentKycVerificationQueryOptions,
  defaultKycPollingPolicy,
  shouldAutomaticallyPollKycVerification,
  type KycPollingPolicy,
  type KycPollingSession,
} from "./kyc.queries";

export type CurrentKycVerificationOptions = Readonly<{
  polling?: boolean;
  policy?: KycPollingPolicy;
}>;

export function useCurrentKycVerification(
  options: CurrentKycVerificationOptions = {},
) {
  const { polling = false, policy = defaultKycPollingPolicy } = options;
  const api = useApiClient();
  const query = useQuery(currentKycVerificationQueryOptions(api.kyc));
  const [, rerender] = useReducer((value: number) => value + 1, 0);
  const session: KycPollingSession = useMemo(
    () =>
      createKycPollingSession({
        intervalMs: policy.intervalMs,
        maxPolls: policy.maxPolls,
      }),
    [policy.intervalMs, policy.maxPolls],
  );
  const { data, dataUpdatedAt, isError, isFetching, refetch } = query;

  useEffect(() => {
    if (isError) session.stop();
  }, [isError, session]);

  useEffect(() => {
    if (
      !polling ||
      isError ||
      isFetching ||
      !session.active() ||
      !shouldAutomaticallyPollKycVerification(data) ||
      session.exhausted(data)
    ) {
      return;
    }

    const timeout = window.setTimeout(() => {
      if (
        !session.active() ||
        !shouldAutomaticallyPollKycVerification(data) ||
        !session.recordAutomaticPoll()
      ) {
        return;
      }
      void refetch({ cancelRefetch: false });
    }, policy.intervalMs);
    return () => window.clearTimeout(timeout);
  }, [
    data,
    dataUpdatedAt,
    isError,
    isFetching,
    policy.intervalMs,
    polling,
    refetch,
    session,
  ]);

  const restartPolling = useCallback(() => {
    session.reset();
    rerender();
  }, [session]);

  return {
    ...query,
    pollingExhausted: Boolean(
      polling && !query.isError && session.exhausted(query.data),
    ),
    restartPolling,
  };
}

export function useStartKycVerification() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation(startKycVerificationMutationOptions(api.kyc, queryClient));
}

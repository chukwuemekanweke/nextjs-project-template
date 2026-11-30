import { ApiError } from "@template/api-client";
import type {
  GetCurrentKycVerificationQueryResponse,
  KycClient,
} from "@template/api-client/kyc";
import { QueryClient, type MutationOptions } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createApiQueryClient } from "../query-client/create-query-client";
import { kycKeys } from "./kyc.keys";
import { startKycVerificationMutationOptions } from "./kyc.mutations";
import {
  createKycPollingSession,
  currentKycVerificationQueryOptions,
  shouldAutomaticallyPollKycVerification,
} from "./kyc.queries";

const policy = { intervalMs: 1_000, maxPolls: 3 };

function verification(
  overrides: Partial<GetCurrentKycVerificationQueryResponse> = {},
): GetCurrentKycVerificationQueryResponse {
  return {
    completedAtUtc: null,
    isVerified: false,
    provider: "kycaid",
    startedAtUtc: "2026-11-28T12:00:00Z",
    status: "Pending",
    submittedAtUtc: null,
    verificationId: "verification-1",
    verificationUrl: "https://forms.kycaid.com/form/1",
    ...overrides,
  };
}

function createClient(overrides: Partial<KycClient> = {}): KycClient {
  return {
    getCurrentKycVerification: vi.fn().mockResolvedValue(verification()),
    startKycVerification: vi.fn().mockResolvedValue({
      provider: "kycaid",
      status: "Pending",
      verificationId: "verification-1",
      verificationUrl: "https://forms.kycaid.com/form/1",
    }),
    ...overrides,
  };
}

function execute<TData>(
  queryClient: QueryClient,
  options: MutationOptions<TData, Error, void, unknown>,
) {
  return queryClient
    .getMutationCache()
    .build(queryClient, options)
    .execute(undefined);
}

describe("KYC query", () => {
  it("uses one stable current-verification key and forwards cancellation", async () => {
    const client = createClient();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    await queryClient.fetchQuery(currentKycVerificationQueryOptions(client));

    expect(kycKeys.current()).toEqual(["kyc", "current"]);
    expect(client.getCurrentKycVerification).toHaveBeenCalledWith({
      signal: expect.any(AbortSignal),
    });
    expect(
      currentKycVerificationQueryOptions(client).refetchInterval,
    ).toBeUndefined();
  });

  it("deduplicates simultaneous consumers through the shared query key", async () => {
    const client = createClient();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const options = currentKycVerificationQueryOptions(client);

    await Promise.all([
      queryClient.fetchQuery(options),
      queryClient.fetchQuery(options),
    ]);

    expect(client.getCurrentKycVerification).toHaveBeenCalledOnce();
  });

  it.each(["Pending", "InProgress"])(
    "allows automatic polling for unverified %s status",
    (status) => {
      expect(
        shouldAutomaticallyPollKycVerification(verification({ status })),
      ).toBe(true);
    },
  );

  it.each([
    "NotStarted",
    "Verified",
    "Rejected",
    "Failed",
    "Expired",
    "Future",
  ])("does not poll the %s status", (status) => {
    expect(
      shouldAutomaticallyPollKycVerification(verification({ status })),
    ).toBe(false);
  });

  it("stops whenever isVerified is authoritative regardless of attempt status", () => {
    expect(
      shouldAutomaticallyPollKycVerification(
        verification({ isVerified: true, status: "InProgress" }),
      ),
    ).toBe(false);
  });

  it("scopes the automatic polling budget to a resettable monitoring session", () => {
    const session = createKycPollingSession(policy);
    const pending = verification({ status: "Pending" });

    // Cached reads, invalidations, and manual refreshes do not touch the budget.
    expect(session.automaticPolls()).toBe(0);
    expect(session.exhausted(pending)).toBe(false);
    expect(session.automaticPolls()).toBe(0);

    expect(session.recordAutomaticPoll()).toBe(true);
    expect(session.recordAutomaticPoll()).toBe(true);
    expect(session.recordAutomaticPoll()).toBe(true);
    expect(session.recordAutomaticPoll()).toBe(false);
    expect(session.exhausted(pending)).toBe(true);

    // A verified stakeholder is never reported as polling-exhausted.
    expect(
      session.exhausted(verification({ isVerified: true, status: "Pending" })),
    ).toBe(false);

    // A successful new attempt or new page session receives a fresh budget.
    session.reset();
    expect(session.automaticPolls()).toBe(0);
    expect(session.exhausted(pending)).toBe(false);

    session.stop();
    expect(session.active()).toBe(false);
    expect(session.recordAutomaticPoll()).toBe(false);
    session.reset();
    expect(session.active()).toBe(true);
  });
});

describe("KYC start mutation", () => {
  it("starts with no request fields and refreshes authoritative state", async () => {
    const client = createClient();
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await execute(
      queryClient,
      startKycVerificationMutationOptions(client, queryClient),
    );

    expect(client.startKycVerification).toHaveBeenCalledWith();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: kycKeys.current() });
  });

  it("also refetches after an ambiguous failure and never retries mutations", async () => {
    const failure = new ApiError({
      kind: "network",
      safeMessage: "Network unavailable",
    });
    const client = createClient({
      startKycVerification: vi.fn().mockRejectedValue(failure),
    });
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");

    await expect(
      execute(
        queryClient,
        startKycVerificationMutationOptions(client, queryClient),
      ),
    ).rejects.toBe(failure);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: kycKeys.current() });
    expect(startKycVerificationMutationOptions(client).retry).toBeUndefined();
    expect(createApiQueryClient().getDefaultOptions().mutations?.retry).toBe(
      false,
    );
  });
});

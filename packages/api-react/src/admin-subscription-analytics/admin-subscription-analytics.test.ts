import { ApiError } from "@template/api-client";
import type { AdminSubscriptionAnalyticsClient } from "@template/api-client/admin-subscription-analytics";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { paymentAnalyticsKeys } from "../admin-payment-analytics/admin-payment-analytics.keys";
import { createApiQueryClient } from "../query-client/create-query-client";
import { subscriptionAnalyticsKeys } from "./admin-subscription-analytics.keys";
import {
  subscriptionAnalyticsPlansQueryOptions,
  subscriptionAnalyticsRenewalRecordsQueryOptions,
  subscriptionAnalyticsRenewalsQueryOptions,
  subscriptionAnalyticsSubscriptionsQueryOptions,
  subscriptionAnalyticsStatusesQueryOptions,
  subscriptionAnalyticsSummaryQueryOptions,
  subscriptionAnalyticsTimelineQueryOptions,
} from "./admin-subscription-analytics.queries";

const planId = "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33";
const currencyId = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";

function client(): AdminSubscriptionAnalyticsClient {
  return {
    plans: vi.fn().mockResolvedValue({ plans: [] }),
    renewals: vi.fn().mockResolvedValue({
      awaitingReconciliationRenewals: 0,
      failedPaymentAttempts: 0,
      failedRenewals: 0,
      pendingRenewals: 0,
      successRate: 0,
      successfulRenewals: 0,
    }),
    renewalRecords: vi
      .fn()
      .mockResolvedValue({ items: [], nextCursor: null, totalCount: 0 }),
    statuses: vi.fn().mockResolvedValue({ statuses: [] }),
    subscriptions: vi
      .fn()
      .mockResolvedValue({ items: [], nextCursor: null, totalCount: 0 }),
    summary: vi.fn().mockResolvedValue({ revenues: [] }),
    timeline: vi.fn().mockResolvedValue({ buckets: [], interval: "Day" }),
  };
}

describe("admin subscription analytics queries", () => {
  const range = { from: "2026-11-01", to: "2026-11-30" };

  it("keys every report by its normalized filters", () => {
    expect(subscriptionAnalyticsKeys.summary(range)).toEqual(
      subscriptionAnalyticsKeys.summary({ ...range, planId: undefined }),
    );
    for (const change of [
      { from: "2026-10-31" },
      { to: "2026-11-29" },
      { planId },
      { ownerType: "Tenant" as const },
      { tenantId: planId },
      { currencyId },
    ]) {
      expect(
        subscriptionAnalyticsKeys.summary(range),
        JSON.stringify(change),
      ).not.toEqual(subscriptionAnalyticsKeys.summary({ ...range, ...change }));
      expect(subscriptionAnalyticsKeys.plans(range)).not.toEqual(
        subscriptionAnalyticsKeys.plans({ ...range, ...change }),
      );
    }
    expect(
      subscriptionAnalyticsKeys.timeline({ ...range, interval: "Day" }),
    ).not.toEqual(
      subscriptionAnalyticsKeys.timeline({ ...range, interval: "Week" }),
    );
  });

  it("keeps every report under its own key", () => {
    const keys = [
      subscriptionAnalyticsKeys.summary(range),
      subscriptionAnalyticsKeys.timeline({ ...range, interval: "Day" }),
      subscriptionAnalyticsKeys.renewals(range),
      subscriptionAnalyticsKeys.plans(range),
      subscriptionAnalyticsKeys.statuses(range),
    ].map((key) => JSON.stringify(key));
    expect(new Set(keys).size).toBe(5);
    expect(subscriptionAnalyticsKeys.all[0]).not.toBe(
      paymentAnalyticsKeys.all[0],
    );
  });

  it("forwards abort signals and the exact query to every report", async () => {
    const api = client();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const query = { ...range, currencyId, ownerType: "Stakeholder" } as const;
    await queryClient.fetchQuery(
      subscriptionAnalyticsSummaryQueryOptions(api, query),
    );
    await queryClient.fetchQuery(
      subscriptionAnalyticsTimelineQueryOptions(api, {
        ...query,
        interval: "Month",
      }),
    );
    await queryClient.fetchQuery(
      subscriptionAnalyticsRenewalsQueryOptions(api, query),
    );
    await queryClient.fetchQuery(
      subscriptionAnalyticsPlansQueryOptions(api, query),
    );
    await queryClient.fetchQuery(
      subscriptionAnalyticsStatusesQueryOptions(api, query),
    );
    const signal = { signal: expect.any(AbortSignal) };
    expect(api.summary).toHaveBeenCalledWith(query, signal);
    expect(api.timeline).toHaveBeenCalledWith(
      { ...query, interval: "Month" },
      signal,
    );
    expect(api.renewals).toHaveBeenCalledWith(query, signal);
    expect(api.plans).toHaveBeenCalledWith(query, signal);
    expect(api.statuses).toHaveBeenCalledWith(query, signal);
  });

  it("keeps previous figures while new filters load and adds no retry override", () => {
    const options = subscriptionAnalyticsSummaryQueryOptions(client(), range);
    expect(options.placeholderData).toBeDefined();
    expect("retry" in options).toBe(false);
  });

  it("reports a 403 as an error without retrying or substituting data", async () => {
    const api = client();
    vi.mocked(api.summary).mockRejectedValue(
      new ApiError({
        kind: "forbidden",
        safeMessage: "You do not have permission.",
        status: 403,
        title: "Forbidden",
      }),
    );
    const queryClient = createApiQueryClient();
    await expect(
      queryClient.fetchQuery(
        subscriptionAnalyticsSummaryQueryOptions(api, range),
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(api.summary).toHaveBeenCalledTimes(1);
    expect(
      queryClient.getQueryData(subscriptionAnalyticsKeys.summary(range)),
    ).toBeUndefined();
  });
});

describe("admin subscription analytics drill-down queries", () => {
  const range = { from: "2026-11-01", to: "2026-11-30" };

  it("keys pages by metric, status, range, filters, cursor and size", () => {
    const active = { ...range, metric: "Active" as const };
    expect(subscriptionAnalyticsKeys.subscriptions(active)).toEqual(
      subscriptionAnalyticsKeys.subscriptions({ ...active, cursor: undefined }),
    );
    for (const change of [
      { metric: "New" as const },
      { metric: "Status" as const, status: "Active" as const },
      { to: "2026-11-15" },
      { planId },
      { ownerType: "Tenant" as const },
      { tenantId: planId },
      { currencyId },
      { cursor: "next" },
      { limit: 10 },
    ]) {
      expect(
        subscriptionAnalyticsKeys.subscriptions(active),
        JSON.stringify(change),
      ).not.toEqual(
        subscriptionAnalyticsKeys.subscriptions({ ...active, ...change }),
      );
    }
    expect(
      subscriptionAnalyticsKeys.renewalRecords({ ...range, outcome: "Failed" }),
    ).not.toEqual(
      subscriptionAnalyticsKeys.renewalRecords({
        ...range,
        outcome: "Successful",
      }),
    );
    // A drill-down never shares a key with the reports.
    expect(subscriptionAnalyticsKeys.subscriptions(active)).not.toEqual(
      subscriptionAnalyticsKeys.summary(range),
    );
  });

  it("runs only when enabled and keeps no placeholder from another figure", async () => {
    const api = client();
    const queryClient = new QueryClient();
    const query = { ...range, metric: "PastDue" as const };

    const closed = subscriptionAnalyticsSubscriptionsQueryOptions(api, query, {
      enabled: false,
    });
    expect(closed.enabled).toBe(false);
    expect(closed.placeholderData).toBeUndefined();

    await queryClient.fetchQuery(
      subscriptionAnalyticsSubscriptionsQueryOptions(api, query),
    );
    expect(api.subscriptions).toHaveBeenCalledWith(query, {
      signal: expect.any(AbortSignal),
    });

    const renewals = subscriptionAnalyticsRenewalRecordsQueryOptions(api, {
      ...range,
      outcome: "Successful",
    });
    expect(renewals.enabled).toBe(true);
    expect(renewals.placeholderData).toBeUndefined();
    await queryClient.fetchQuery(renewals);
    expect(api.renewalRecords).toHaveBeenCalledTimes(1);
  });
});

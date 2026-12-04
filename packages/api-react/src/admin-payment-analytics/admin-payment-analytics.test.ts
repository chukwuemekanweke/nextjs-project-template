import type { AdminPaymentAnalyticsClient } from "@template/api-client/admin-payment-analytics";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { activeUserAnalyticsKeys } from "../admin-active-user-analytics/admin-active-user-analytics.keys";
import { paymentAnalyticsKeys } from "./admin-payment-analytics.keys";
import {
  paymentAnalyticsSummaryQueryOptions,
  paymentAnalyticsTimelineQueryOptions,
} from "./admin-payment-analytics.queries";

function client(): AdminPaymentAnalyticsClient {
  return {
    intents: vi.fn().mockResolvedValue({ intents: [] }),
    providers: vi.fn().mockResolvedValue({ providers: [] }),
    statuses: vi.fn().mockResolvedValue({ statuses: [] }),
    summary: vi.fn().mockResolvedValue({
      currencies: [],
      processingCount: 0,
      successRate: 0,
      successfulCount: 0,
      transactionCount: 0,
      underpaidCount: 0,
      unsuccessfulCount: 0,
    }),
    timeline: vi.fn().mockResolvedValue({ buckets: [], interval: "Day" }),
  };
}

describe("admin payment analytics queries", () => {
  it("keys every report by its normalized filters", () => {
    const range = { from: "2026-11-01", to: "2026-11-30" };
    expect(paymentAnalyticsKeys.summary(range)).toEqual(
      paymentAnalyticsKeys.summary({ ...range, currencyId: undefined }),
    );
    expect(paymentAnalyticsKeys.summary(range)).not.toEqual(
      paymentAnalyticsKeys.summary({ ...range, currencyId: "c" }),
    );
    expect(paymentAnalyticsKeys.summary(range)).not.toEqual(
      paymentAnalyticsKeys.statuses(range),
    );
    expect(
      paymentAnalyticsKeys.timeline({ ...range, interval: "Day" }),
    ).not.toEqual(
      paymentAnalyticsKeys.timeline({ ...range, interval: "Week" }),
    );
  });

  it("stays independent of other admin analytics domains", () => {
    expect(paymentAnalyticsKeys.all[0]).not.toBe(
      activeUserAnalyticsKeys.all[0],
    );
  });

  it("forwards abort signals and the exact query", async () => {
    const api = client();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const query = {
      from: "2026-11-01",
      paymentStatus: "Failed",
      to: "2026-11-30",
    } as const;
    await queryClient.fetchQuery(
      paymentAnalyticsSummaryQueryOptions(api, query),
    );
    await queryClient.fetchQuery(
      paymentAnalyticsTimelineQueryOptions(api, {
        ...query,
        interval: "Month",
      }),
    );
    expect(api.summary).toHaveBeenCalledWith(query, {
      signal: expect.any(AbortSignal),
    });
    expect(api.timeline).toHaveBeenCalledWith(
      { ...query, interval: "Month" },
      { signal: expect.any(AbortSignal) },
    );
  });
});

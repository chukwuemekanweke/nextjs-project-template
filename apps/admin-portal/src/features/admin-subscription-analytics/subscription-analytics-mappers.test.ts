import { ApiError } from "@template/api-client";
import type {
  SubscriptionAnalyticsPlansResponse,
  SubscriptionAnalyticsRenewalsResponse,
  SubscriptionAnalyticsStatusesResponse,
  SubscriptionAnalyticsSummaryResponse,
  SubscriptionAnalyticsTimelineResponse,
} from "@template/api-client/admin-subscription-analytics";
import type { AdminSubscriptionPlanResponse } from "@template/api-client/admin-subscription-plans";
import type { CurrencyResponse } from "@template/api-client/reference-data";
import { describe, expect, it, vi } from "vitest";
import type { SubscriptionAnalyticsDrillDown } from "./subscription-analytics-drilldown";
import {
  currencyDirectoryById,
  drillDownFilterLabels,
  mapCurrencyOptions,
  mapPlanOptions,
  mapSubscriptionAnalyticsState,
  mapTenantOptions,
  selectRevenueCurrency,
  subscriptionAnalyticsErrorMessage,
  type AnalyticsRead,
  type SubscriptionAnalyticsReads,
} from "./subscription-analytics-mappers";
import type {
  SubscriptionAnalyticsFilters,
  SubscriptionAnalyticsModel,
} from "./subscription-analytics-model";

const NGN = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";
const USD = "2c1d6d1f-6a4b-4c38-9a59-7f3d2e1b0c44";
const BASIC = "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33";
const PRO = "7e2a1c3b-4d5e-4f60-8a71-92b3c4d5e6f7";
const range = { end: "2026-11-30", start: "2026-11-01" };

const filters: SubscriptionAnalyticsFilters = {
  currency: "",
  customRange: range,
  interval: "week",
  owner: "",
  plan: "",
  range: "30d",
  tenant: "",
};

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";

const currencyDirectory: CurrencyResponse[] = [
  {
    currencyCode: "NGN",
    currencyId: NGN,
    isActive: true,
    decimalPlaces: 2,
    name: "Naira",
  },
  {
    currencyCode: "USD",
    currencyId: USD,
    isActive: false,
    decimalPlaces: 2,
    name: "US Dollar",
  },
];

const ok = <T>(data: T): AnalyticsRead<T> => ({
  data,
  error: null,
  isPending: false,
});
const pending = <T>(): AnalyticsRead<T> => ({
  data: undefined,
  error: null,
  isPending: true,
});
const failed = <T>(error: unknown): AnalyticsRead<T> => ({
  data: undefined,
  error,
  isPending: false,
});

const apiError = (
  status: number,
  kind: ApiError["kind"],
  extra: Partial<ConstructorParameters<typeof ApiError>[0]> = {},
) =>
  new ApiError({
    kind,
    safeMessage: "Request failed.",
    status,
    title: "Problem",
    ...extra,
  });

function summary(
  patch: Partial<SubscriptionAnalyticsSummaryResponse> = {},
): SubscriptionAnalyticsSummaryResponse {
  return {
    activeSubscriptions: 1_204,
    cancelAtPeriodEndSubscriptions: 41,
    churnedSubscriptions: 37,
    failedRenewals: 13,
    from: "2026-11-01",
    newSubscriptions: 142,
    pastDueSubscriptions: 23,
    renewalSuccessRate: 94.98,
    revenues: [
      {
        arr: 74_400_000,
        currencyCode: "NGN",
        currencyId: NGN,
        mrr: 6_200_000,
      },
    ],
    snapshotAtUtc: "2026-11-30T23:59:59.9999999+00:00",
    successfulRenewals: 246,
    to: "2026-11-30",
    ...patch,
  };
}

const timeline: SubscriptionAnalyticsTimelineResponse = {
  buckets: [
    {
      activeSubscriptions: 1_150,
      churnedSubscriptions: 9,
      failedRenewals: 2,
      newSubscriptions: 30,
      periodEnd: "2026-11-01",
      periodStart: "2026-10-26",
      revenues: [
        {
          arr: 72_000_000,
          currencyCode: "NGN",
          currencyId: NGN,
          mrr: 6_000_000,
        },
      ],
      successfulRenewals: 51,
    },
    {
      activeSubscriptions: 1_204,
      churnedSubscriptions: 11,
      failedRenewals: 3,
      newSubscriptions: 40,
      periodEnd: "2026-11-08",
      periodStart: "2026-11-02",
      revenues: [
        {
          arr: 74_400_000,
          currencyCode: "NGN",
          currencyId: NGN,
          mrr: 6_200_000,
        },
      ],
      successfulRenewals: 60,
    },
  ],
  interval: "Week",
};

const renewals: SubscriptionAnalyticsRenewalsResponse = {
  awaitingReconciliationRenewals: 1,
  failedPaymentAttempts: 19,
  failedRenewals: 13,
  pendingRenewals: 4,
  successRate: 94.98,
  successfulRenewals: 246,
};

const plans: SubscriptionAnalyticsPlansResponse = {
  plans: [
    {
      percentage: 57.14,
      planCode: "basic",
      planId: BASIC,
      planName: "Basic",
      subscriptionCount: 4,
    },
    {
      percentage: 42.86,
      planCode: "pro",
      planId: PRO,
      planName: "Pro",
      subscriptionCount: 3,
    },
  ],
};

const statuses: SubscriptionAnalyticsStatusesResponse = {
  statuses: [
    { percentage: 70, status: "Active", subscriptionCount: 7 },
    { percentage: 20, status: "Cancelled", subscriptionCount: 2 },
    { percentage: 10, status: "Expired", subscriptionCount: 1 },
    { percentage: 0, status: "Pending", subscriptionCount: 0 },
  ],
};

function reads(
  patch: Partial<SubscriptionAnalyticsReads> = {},
): SubscriptionAnalyticsReads {
  return {
    plans: ok(plans),
    renewals: ok(renewals),
    statuses: ok(statuses),
    summary: ok(summary()),
    timeline: ok(timeline),
    ...patch,
  };
}

function ready(
  state: ReturnType<typeof mapSubscriptionAnalyticsState>,
): SubscriptionAnalyticsModel {
  if (state.state !== "ready") throw new Error(`state is ${state.state}`);
  return state.data;
}

const metric = (model: SubscriptionAnalyticsModel, id: string) =>
  model.metrics.find((item) => item.id === id);

describe("mapSubscriptionAnalyticsState", () => {
  it("maps every backend count, rate and revenue figure as reported", () => {
    const model = ready(mapSubscriptionAnalyticsState(reads(), filters, range));
    expect(model.metrics.map((item) => [item.id, item.label])).toEqual([
      ["active", "Active subscriptions"],
      ["mrr", "MRR (NGN)"],
      ["arr", "ARR (NGN)"],
      ["renewal-success", "Renewal success"],
      ["new", "New"],
      ["churned", "Churned"],
      ["past-due", "Past due"],
      ["cancel-at-period-end", "Cancel at period end"],
    ]);
    expect(metric(model, "active")?.metric).toMatchObject({
      context: "At period end",
      value: "1,204",
    });
    expect(metric(model, "new")?.metric).toMatchObject({ value: "142" });
    expect(metric(model, "churned")?.metric).toMatchObject({ value: "37" });
    expect(metric(model, "past-due")?.metric).toMatchObject({ value: "23" });
    expect(metric(model, "cancel-at-period-end")?.metric).toMatchObject({
      value: "41",
    });
    // MRR/ARR are backend values (actual amounts), not MRR × 12 here.
    expect(metric(model, "mrr")?.metric).toMatchObject({
      exactValue: "NGN 6,200,000.00",
      state: "ready",
    });
    expect(metric(model, "arr")?.metric).toMatchObject({
      exactValue: "NGN 74,400,000.00",
    });
    // The backend's rate, not successful / (successful + failed) recomputed.
    expect(metric(model, "renewal-success")?.metric).toEqual({
      context: "246 successful · 13 failed",
      state: "ready",
      value: "94.98%",
    });
    expect(model.reportedCurrencyCode).toBe("NGN");
    expect(model.reportingRange).toEqual(range);
    expect(model.reportingNotice).toContain("1 Nov – 30 Nov 2026 (UTC)");
    expect(model.subscriptionsHref).toBe("/subscriptions");
  });

  it("uses the backend buckets and interval exactly", () => {
    const model = ready(mapSubscriptionAnalyticsState(reads(), filters, range));
    expect(model.activeTrend).toMatchObject({
      categories: ["26 Oct", "2 Nov"],
      series: [{ label: "Active", values: [1_150, 1_204] }],
    });
    expect(model.lifecycleTrend).toMatchObject({
      series: [
        { label: "New", values: [30, 40] },
        { label: "Churned", values: [9, 11] },
      ],
    });
    expect(model.renewalTrend).toMatchObject({
      series: [
        { label: "Successful", values: [51, 60] },
        { label: "Failed", values: [2, 3] },
      ],
    });
    expect(model.mrrTrend).toMatchObject({
      series: [{ label: "MRR (NGN)", values: [6_000_000, 6_200_000] }],
      summary: expect.stringContaining("each week"),
    });
    expect(model.renewalPipeline).toBe(
      "Successful 246 · Failed 13 · Pending 4 · Awaiting reconciliation 1 · Failed payment attempts 19",
    );
  });

  it("shows backend plan percentages and links current active subscriptions on each plan", () => {
    const model = ready(
      mapSubscriptionAnalyticsState(
        reads(),
        { ...filters, owner: "Tenant", plan: BASIC },
        range,
      ),
    );
    expect(model.planBreakdown).toMatchObject({
      segments: [
        {
          href: `/subscriptions?status=Active&plan=${BASIC}&owner=Tenant`,
          label: "Basic",
          share: "57.14%",
          value: 4,
        },
        {
          href: `/subscriptions?status=Active&plan=${PRO}&owner=Tenant`,
          label: "Pro",
          share: "42.86%",
          value: 3,
        },
      ],
      state: "ready",
    });
    expect(model.subscriptionsHref).toBe(
      `/subscriptions?plan=${BASIC}&owner=Tenant`,
    );
  });

  it("formats fractional revenue for display without rescaling it", () => {
    const model = ready(
      mapSubscriptionAnalyticsState(
        reads({
          summary: ok(
            summary({
              revenues: [
                {
                  arr: "99999.99996",
                  currencyCode: "NGN",
                  currencyId: NGN,
                  mrr: "8333.33333",
                },
              ],
            }),
          ),
        }),
        filters,
        range,
      ),
    );
    expect(metric(model, "mrr")?.metric).toMatchObject({
      exactValue: "NGN 8,333.33",
    });
    expect(metric(model, "arr")?.metric).toMatchObject({
      exactValue: "NGN 100,000.00",
    });
  });

  describe("revenue currencies", () => {
    const twoCurrencies = summary({
      revenues: [
        { arr: 12, currencyCode: "USD", currencyId: USD, mrr: 1 },
        {
          arr: 120_000,
          currencyCode: "NGN",
          currencyId: NGN,
          mrr: 10_000,
        },
      ],
    });
    const twoCurrencyTimeline: SubscriptionAnalyticsTimelineResponse = {
      buckets: timeline.buckets.map((bucket) => ({
        ...bucket,
        revenues: [
          ...bucket.revenues,
          { arr: 12, currencyCode: "USD", currencyId: USD, mrr: 1 },
        ],
      })),
      interval: "Week",
    };

    it("never combines currencies: requires a choice and lists each separately", () => {
      const model = ready(
        mapSubscriptionAnalyticsState(
          reads({
            summary: ok(twoCurrencies),
            timeline: ok(twoCurrencyTimeline),
          }),
          filters,
          range,
        ),
      );
      expect(model.reportedCurrencyCode).toBe("");
      expect(metric(model, "mrr")).toEqual({
        id: "mrr",
        label: "MRR",
        metric: {
          reason:
            "Reported in NGN, USD. Choose a currency; amounts are never combined.",
          state: "unavailable",
        },
      });
      expect(metric(model, "arr")?.metric.state).toBe("unavailable");
      expect(model.mrrTrend.state).toBe("unavailable");
      expect(model.currencyRevenues).toEqual([
        {
          arr: "NGN 120,000.00",
          currencyCode: "NGN",
          currencyId: NGN,
          mrr: "NGN 10,000.00",
        },
        {
          arr: "$12.00",
          currencyCode: "USD",
          currencyId: USD,
          mrr: "$1.00",
        },
      ]);
    });

    it("shows only the selected currency's revenue and history", () => {
      const model = ready(
        mapSubscriptionAnalyticsState(
          reads({
            summary: ok(twoCurrencies),
            timeline: ok(twoCurrencyTimeline),
          }),
          { ...filters, currency: USD },
          range,
        ),
      );
      expect(model.reportedCurrencyCode).toBe("USD");
      expect(metric(model, "mrr")).toMatchObject({
        label: "MRR (USD)",
        metric: { exactValue: "$1.00" },
      });
      expect(model.mrrTrend).toMatchObject({
        series: [{ label: "MRR (USD)", values: [1, 1] }],
      });
      expect(model.currencyRevenues).toBeUndefined();
    });

    it("reports no revenue for a selected currency without inventing an amount", () => {
      const model = ready(
        mapSubscriptionAnalyticsState(
          reads({ summary: ok(summary({ revenues: [] })) }),
          { ...filters, currency: USD },
          range,
          currencyDirectoryById(currencyDirectory),
        ),
      );
      expect(metric(model, "mrr")).toEqual({
        id: "mrr",
        label: "MRR (USD)",
        metric: {
          reason: "No recurring revenue in USD at the end of this period.",
          state: "unavailable",
        },
      });
      expect(model.mrrTrend).toEqual({
        message: "No recurring revenue in USD was reported for this period.",
        state: "empty",
      });
    });

    it("reports no revenue at all as unavailable, never as zero", () => {
      const model = ready(
        mapSubscriptionAnalyticsState(
          reads({
            summary: ok(summary({ revenues: [] })),
            timeline: ok({
              buckets: timeline.buckets.map((bucket) => ({
                ...bucket,
                revenues: [],
              })),
              interval: "Week",
            }),
          }),
          filters,
          range,
        ),
      );
      expect(metric(model, "mrr")?.metric).toEqual({
        reason: "No recurring revenue for these filters.",
        state: "unavailable",
      });
      expect(model.mrrTrend.state).toBe("empty");
      expect(JSON.stringify(model.metrics)).not.toMatch(/NGN 0|₦0/);
    });

    it("does not label the previous filters' amounts with a new currency", () => {
      const model = ready(
        mapSubscriptionAnalyticsState(
          reads({
            summary: { ...ok(summary()), isPlaceholderData: true },
            timeline: { ...ok(timeline), isPlaceholderData: true },
          }),
          { ...filters, currency: USD },
          range,
        ),
      );
      expect(model.refreshing).toBe(true);
      expect(metric(model, "mrr")?.metric).toEqual({ state: "loading" });
      expect(model.mrrTrend).toEqual({ state: "loading" });
    });
  });

  it("reports a null renewal success rate as not available, never 0%", () => {
    const model = ready(
      mapSubscriptionAnalyticsState(
        reads({
          summary: ok(
            summary({
              failedRenewals: 0,
              renewalSuccessRate: null,
              successfulRenewals: 0,
            }),
          ),
        }),
        filters,
        range,
      ),
    );
    expect(metric(model, "renewal-success")?.metric).toEqual({
      reason: "No renewals completed in this period.",
      state: "unavailable",
    });
  });

  it("shows a real 0% renewal success rate when every renewal failed", () => {
    const model = ready(
      mapSubscriptionAnalyticsState(
        reads({
          summary: ok(
            summary({
              failedRenewals: 3,
              renewalSuccessRate: 0,
              successfulRenewals: 0,
            }),
          ),
        }),
        filters,
        range,
      ),
    );
    expect(metric(model, "renewal-success")?.metric).toMatchObject({
      state: "ready",
      value: "0%",
    });
  });

  it("uses the directory's decimal places for display and never guesses one", () => {
    const XOF = "4d4d4d4d-5e5e-4f6f-8a7a-9b9b9b9b9b9b";
    const XYZ = "6e6e6e6e-7f7f-4a8a-9b9b-0c0c0c0c0c0c";
    const revenue = (currencyId: string, currencyCode: string) => ({
      arr: 60000,
      currencyCode,
      currencyId,
      mrr: 5000,
    });
    const directory = currencyDirectoryById([
      {
        currencyCode: "XOF",
        currencyId: XOF,
        isActive: true,
        decimalPlaces: 0,
        name: "West African CFA franc",
      },
      {
        currencyCode: "XYZ",
        currencyId: XYZ,
        isActive: false,
        decimalPlaces: null,
        name: "Example",
      },
    ]);
    const zeroDecimal = ready(
      mapSubscriptionAnalyticsState(
        reads({
          summary: ok(summary({ revenues: [revenue(XOF, "XOF")] })),
          timeline: ok({ buckets: [], interval: "Day" }),
        }),
        filters,
        range,
        directory,
      ),
    );
    expect(zeroDecimal.reportedCurrencyDecimalPlaces).toBe(0);
    expect(metric(zeroDecimal, "mrr")?.metric).toMatchObject({
      exactValue: expect.stringMatching(/5,000$/),
      state: "ready",
    });

    const unknown = ready(
      mapSubscriptionAnalyticsState(
        reads({
          summary: ok(summary({ revenues: [revenue(XYZ, "XYZ")] })),
          timeline: ok({ buckets: [], interval: "Day" }),
        }),
        filters,
        range,
        directory,
      ),
    );
    expect(unknown.reportedCurrencyDecimalPlaces).toBeNull();
    // Unknown precision: the actual amount with its own digits, unscaled.
    expect(metric(unknown, "mrr")?.metric).toEqual({
      state: "ready",
      value: expect.stringMatching(/^XYZ\s5,000$/),
    });
  });

  it("shows empty history and plan states for a period without data", () => {
    const model = ready(
      mapSubscriptionAnalyticsState(
        reads({
          plans: ok({ plans: [] }),
          summary: ok(
            summary({
              activeSubscriptions: 0,
              newSubscriptions: 0,
              revenues: [],
            }),
          ),
          timeline: ok({ buckets: [], interval: "Day" }),
        }),
        filters,
        range,
      ),
    );
    expect(metric(model, "active")?.metric).toMatchObject({ value: "0" });
    expect(model.activeTrend).toEqual({
      message: "No subscription activity was reported for this period.",
      state: "empty",
    });
    expect(model.planBreakdown).toMatchObject({ segments: [], state: "ready" });
  });

  it("keeps section loading and errors independent of the summary", () => {
    const model = ready(
      mapSubscriptionAnalyticsState(
        reads({
          plans: failed(
            apiError(503, "server", {
              correlationId: "0HN8:9",
              traceId: TRACE_ID,
            }),
          ),
          renewals: failed(new Error("boom")),
          timeline: pending(),
        }),
        filters,
        range,
      ),
    );
    expect(model.activeTrend).toEqual({ state: "loading" });
    expect(model.mrrTrend).toEqual({ state: "loading" });
    expect(model.planBreakdown).toEqual({
      message: `The plan breakdown are temporarily unavailable. Try again shortly. Request ID: 0HN8:9. Trace ID: ${TRACE_ID}.`,
      state: "error",
    });
    expect(model.renewalPipeline).toBe(
      "Pending renewal counts could not be loaded.",
    );
  });

  it("returns loading, forbidden and error screen states without sample data", () => {
    expect(
      mapSubscriptionAnalyticsState(
        reads({ summary: pending() }),
        filters,
        range,
      ),
    ).toEqual({ state: "loading" });

    expect(
      mapSubscriptionAnalyticsState(
        reads({
          summary: failed(
            apiError(403, "forbidden", {
              correlationId: "corr-1",
              traceId: TRACE_ID,
            }),
          ),
        }),
        filters,
        range,
      ),
    ).toEqual({
      permission: "subscriptions.analytics.read",
      requestDetails: {
        path: "/api/v1/admin/subscriptions/analytics/summary",
        requestId: "corr-1",
        traceId: TRACE_ID,
      },
      state: "forbidden",
    });

    const unauthorized = mapSubscriptionAnalyticsState(
      reads({ summary: failed(apiError(401, "unauthorized")) }),
      filters,
      range,
    );
    expect(unauthorized).toEqual({
      message:
        "Your session has expired. Sign in again to view subscription analytics.",
      state: "error",
    });
  });
});

describe("subscriptionAnalyticsErrorMessage", () => {
  it.each([
    [
      apiError(400, "validation", {
        code: "validation_failed",
        correlationId: "c-400",
      }),
      "The selected filters were not accepted. Choose a reporting period of at most 366 days and try again. Request ID: c-400.",
    ],
    [
      apiError(422, "validation", {
        code: "currency_not_found",
        correlationId: "c-422",
      }),
      "The selected currency is no longer recognized. Choose another currency. Request ID: c-422.",
    ],
    [
      apiError(0, "network"),
      "Subscription analytics could not be reached. Check your connection and try again.",
    ],
    [
      apiError(500, "server", { correlationId: "c-500" }),
      "Subscription analytics are temporarily unavailable. Try again shortly. Request ID: c-500.",
    ],
    [new Error("socket"), "Subscription analytics could not be loaded."],
  ])("describes %s distinctly", (error, message) => {
    expect(subscriptionAnalyticsErrorMessage(error)).toBe(message);
  });

  it("drops request ids that are not safe to show", () => {
    expect(
      subscriptionAnalyticsErrorMessage(
        apiError(500, "server", {
          correlationId: "<script>",
          traceId: "not-a-trace",
        }),
      ),
    ).not.toMatch(/<script>|not-a-trace|Request ID|Trace ID/);
  });
});

describe("filter options", () => {
  const directory: AdminSubscriptionPlanResponse[] = [
    {
      code: "basic",
      createdAtUtc: "2026-01-01T00:00:00Z",
      currencyCode: "NGN",
      currencyId: NGN,
      id: BASIC,
      isActive: true,
      name: "Basic",
      prices: [],
    },
    {
      code: "legacy",
      createdAtUtc: "2026-01-01T00:00:00Z",
      currencyCode: "USD",
      currencyId: USD,
      id: PRO,
      isActive: false,
      name: "Legacy",
      prices: [],
    },
  ];

  it("offers backend plan ids and keeps an unknown selection visible", () => {
    expect(mapPlanOptions(ok(directory), "")).toEqual({
      options: [
        { label: "Basic", value: BASIC },
        { label: "Legacy (inactive)", value: PRO },
      ],
      state: "ready",
    });
    const unknown = "9a9a9a9a-1b1b-4c4c-8d8d-0e0e0e0e0e0e";
    expect(mapPlanOptions(ok(directory), unknown)).toMatchObject({
      options: expect.arrayContaining([
        { label: "Selected plan", value: unknown },
      ]),
    });
    expect(mapPlanOptions(failed(apiError(403, "forbidden")), "")).toEqual({
      message: "You don't have permission to list plans.",
      state: "error",
    });
  });

  it("offers currency ids (never codes) from the currency directory and reported revenue", () => {
    const options = mapCurrencyOptions(
      ok(currencyDirectory),
      ok(
        summary({
          revenues: [
            {
              arr: 0,
              currencyCode: "EUR",
              currencyId: "3e3e3e3e-4f4f-4a5a-8b6b-7c7c7c7c7c7c",
              mrr: 0,
            },
          ],
        }),
      ),
      "",
    );
    expect(options).toEqual({
      options: [
        { label: "EUR", value: "3e3e3e3e-4f4f-4a5a-8b6b-7c7c7c7c7c7c" },
        { label: "NGN · Naira", value: NGN },
        { label: "USD · US Dollar (inactive)", value: USD },
      ],
      state: "ready",
    });
    expect(mapCurrencyOptions(pending(), pending(), "")).toEqual({
      state: "loading",
    });
    expect(
      mapCurrencyOptions(failed(new Error()), failed(new Error()), ""),
    ).toMatchObject({ state: "error" });
  });

  it("offers tenants from the tenant directory and keeps an unlisted selection", () => {
    const tenant = "1a1a1a1a-2b2b-4c3c-8d4d-5e5e5e5e5e5e";
    const deleted = "9f9f9f9f-8e8e-4d7d-8c6c-5b5b5b5b5b5b";
    expect(
      mapTenantOptions(ok([{ id: tenant, name: "Acme" }]), deleted),
    ).toEqual({
      options: [
        { label: "Acme", value: tenant },
        { label: "Selected tenant", value: deleted },
      ],
      state: "ready",
    });
    expect(mapTenantOptions(pending(), "")).toEqual({ state: "loading" });
    expect(mapTenantOptions(failed(apiError(403, "forbidden")), "")).toEqual({
      message: "You don't have permission to list tenants.",
      state: "error",
    });
  });

  it("selects revenue only by currency id", () => {
    expect(
      selectRevenueCurrency([{ currencyCode: "NGN", currencyId: NGN }], ""),
    ).toEqual({ currency: { code: "NGN", id: NGN }, kind: "single" });
    expect(selectRevenueCurrency([], "NGN")).toEqual({
      currencyCode: "",
      kind: "none",
    });
  });
});

describe("subscription status distribution", () => {
  it("shows backend statuses, counts and percentages in semantic colours", () => {
    const model = ready(mapSubscriptionAnalyticsState(reads(), filters, range));
    expect(model.statusBreakdown).toMatchObject({
      segments: [
        {
          color: "var(--color-success)",
          label: "Active",
          share: "70%",
          value: 7,
        },
        {
          color: "var(--color-danger)",
          label: "Cancelled",
          share: "20%",
          value: 2,
        },
        {
          color: "var(--color-warning)",
          label: "Expired",
          share: "10%",
          value: 1,
        },
      ],
      state: "ready",
      summary:
        "Subscriptions by latest status at the end of the period: Active 7 (70%), Cancelled 2 (20%), Expired 1 (10%).",
    });
  });

  it("keeps an unknown backend status, neutral and not selectable", () => {
    const drill = vi.fn();
    const model = ready(
      mapSubscriptionAnalyticsState(
        reads({
          statuses: ok({
            statuses: [
              { percentage: 100, status: "OnHold", subscriptionCount: 4 },
            ],
          }),
        }),
        filters,
        range,
        new Map(),
        drill,
      ),
    );
    expect(model.statusBreakdown).toMatchObject({
      segments: [
        { color: "var(--color-chart-axis)", label: "On hold", value: 4 },
      ],
    });
    const [segment] =
      model.statusBreakdown.state === "ready"
        ? model.statusBreakdown.segments
        : [];
    expect(segment?.onSelect).toBeUndefined();
  });

  it("has its own empty, loading and error states", () => {
    const empty = ready(
      mapSubscriptionAnalyticsState(
        reads({ statuses: ok({ statuses: [] }) }),
        filters,
        range,
      ),
    );
    expect(empty.statusBreakdown).toMatchObject({
      segments: [],
      summary: "No subscriptions match these filters.",
    });
    expect(
      ready(
        mapSubscriptionAnalyticsState(
          reads({ statuses: pending() }),
          filters,
          range,
        ),
      ).statusBreakdown,
    ).toEqual({ state: "loading" });
    expect(
      ready(
        mapSubscriptionAnalyticsState(
          reads({ statuses: failed(apiError(503, "server")) }),
          filters,
          range,
        ),
      ).statusBreakdown,
    ).toMatchObject({ state: "error" });
  });
});

describe("drill-down wiring", () => {
  function wired(patch: Partial<SubscriptionAnalyticsReads> = {}) {
    const opened: SubscriptionAnalyticsDrillDown[] = [];
    const model = ready(
      mapSubscriptionAnalyticsState(
        reads(patch),
        filters,
        range,
        new Map(),
        (drillDown) => opened.push(drillDown),
      ),
    );
    return { model, opened };
  }

  it("opens the five count KPIs; MRR, ARR and the renewal rate stay informational", () => {
    const { model, opened } = wired();
    for (const item of model.metrics) item.onSelect?.();
    expect(
      model.metrics.filter((item) => item.onSelect).map((item) => item.id),
    ).toEqual(["active", "new", "churned", "past-due", "cancel-at-period-end"]);
    expect(opened).toEqual(
      ["Active", "New", "Churned", "PastDue", "CancelAtPeriodEnd"].map(
        (metric) => ({ kind: "subscriptions", metric, range }),
      ),
    );
    expect(metric(model, "active")?.selectLabel).toBe(
      "List the active subscriptions",
    );
  });

  it("opens a plan segment in the dialog instead of navigating away", () => {
    const { model, opened } = wired();
    const segments =
      model.planBreakdown.state === "ready" ? model.planBreakdown.segments : [];
    expect(segments[0]?.href).toBeUndefined();
    segments[0]?.onSelect?.();
    expect(opened).toEqual([
      {
        kind: "subscriptions",
        metric: "Active",
        plan: { id: BASIC, name: "Basic" },
        range,
      },
    ]);
  });

  it("opens a status segment with its backend status", () => {
    const { model, opened } = wired();
    const segments =
      model.statusBreakdown.state === "ready"
        ? model.statusBreakdown.segments
        : [];
    segments[2]?.onSelect?.();
    expect(opened).toEqual([
      { kind: "subscriptions", metric: "Status", range, status: "Expired" },
    ]);
  });

  it("opens a timeline bucket clamped to the reporting period", () => {
    const { model, opened } = wired();
    model.activeSelection?.onSelect?.("26 Oct", 0);
    model.lifecycleSelection?.onSelectSeries?.("2 Nov", "Churned", 1);
    model.renewalSelection?.onSelectSeries?.("26 Oct", "Failed", 0);
    model.activeSelection?.onSelect?.(null, 0);
    expect(opened).toEqual([
      {
        kind: "subscriptions",
        metric: "Active",
        period: "26 Oct",
        range: { end: "2026-11-01", start: "2026-11-01" },
      },
      {
        kind: "subscriptions",
        metric: "Churned",
        period: "2 Nov",
        range: { end: "2026-11-08", start: "2026-11-02" },
      },
      {
        kind: "renewals",
        outcome: "Failed",
        period: "26 Oct",
        range: { end: "2026-11-01", start: "2026-11-01" },
      },
    ]);
  });

  it("opens a legend series across the whole period", () => {
    const { model, opened } = wired();
    model.lifecycleSelection?.onSelectLegend?.("New");
    model.renewalSelection?.onSelectLegend?.("Successful");
    model.renewalSelection?.onSelectLegend?.("Pending");
    expect(opened).toEqual([
      { kind: "subscriptions", metric: "New", range },
      { kind: "renewals", outcome: "Successful", range },
    ]);
  });

  it("never drills into figures still showing a previous query's values", () => {
    const stale = <T>(data: T): AnalyticsRead<T> => ({
      ...ok(data),
      isPlaceholderData: true,
    });
    const { model } = wired({
      plans: stale(plans),
      statuses: stale(statuses),
      summary: stale(summary()),
      timeline: stale(timeline),
    });
    expect(model.metrics.some((item) => item.onSelect)).toBe(false);
    expect(model.activeSelection).toBeUndefined();
    expect(model.lifecycleSelection).toBeUndefined();
    expect(model.renewalSelection).toBeUndefined();
    const planSegments =
      model.planBreakdown.state === "ready" ? model.planBreakdown.segments : [];
    expect(planSegments.some((segment) => segment.onSelect)).toBe(false);
  });

  it("names the inherited filters from their options", () => {
    expect(
      drillDownFilterLabels(
        {
          ...filters,
          currency: NGN,
          owner: "Stakeholder",
          plan: PRO,
          tenant: BASIC,
        },
        {
          currencies: {
            options: [{ label: "NGN · Naira", value: NGN }],
            state: "ready",
          },
          plans: { state: "loading" },
          tenants: { options: [], state: "ready" },
        },
      ),
    ).toEqual({
      currency: "NGN · Naira",
      owner: "User",
      plan: "Selected",
      tenant: "Selected",
    });
    expect(drillDownFilterLabels(filters, {})).toEqual({
      currency: undefined,
      owner: undefined,
      plan: undefined,
      tenant: undefined,
    });
  });
});

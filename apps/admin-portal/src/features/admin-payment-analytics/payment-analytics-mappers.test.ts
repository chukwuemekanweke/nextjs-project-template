import { ApiError } from "@template/api-client";
import type {
  PaymentAnalyticsCurrency,
  PaymentAnalyticsSummaryResponse,
  PaymentAnalyticsTimelineBucket,
} from "@template/api-client/admin-payment-analytics";
import { describe, expect, it } from "vitest";
import {
  mapCurrencyOptions,
  mapPaymentAnalyticsState,
  type AnalyticsRead,
  type PaymentAnalyticsReads,
} from "./payment-analytics-mappers";
import type { PaymentAnalyticsFilters } from "./payment-analytics-model";

const NGN = "11111111-1111-4111-8111-111111111111";
const USD = "22222222-2222-4222-8222-222222222222";
const PROVIDER = "33333333-3333-4333-8333-333333333333";
const range = { end: "2026-11-30", start: "2026-11-01" };

const filters: PaymentAnalyticsFilters = {
  currency: "",
  customRange: range,
  intent: "",
  interval: "week",
  provider: "",
  range: "custom",
  status: "",
};

const volumes = {
  attemptedVolume: 0,
  cancelledVolume: 0,
  expiredVolume: 0,
  failedVolume: 0,
  processingVolume: 0,
  successfulVolume: 0,
  underpaidVolume: 0,
};

const currency = (
  id: string,
  code: string,
  overrides: Partial<PaymentAnalyticsCurrency> = {},
): PaymentAnalyticsCurrency => ({
  ...volumes,
  averageSuccessfulTransactionValue: 0,
  currencyCode: code,
  currencyId: id,
  transactionCount: 0,
  underpaidCount: 0,
  ...overrides,
});

const summary = (
  overrides: Partial<PaymentAnalyticsSummaryResponse> = {},
): PaymentAnalyticsSummaryResponse => ({
  currencies: [],
  processingCount: 0,
  successRate: 0,
  successfulCount: 0,
  transactionCount: 0,
  underpaidCount: 0,
  unsuccessfulCount: 0,
  ...overrides,
});

const ready = <T>(data: T): AnalyticsRead<T> => ({
  data,
  error: null,
  isPending: false,
});
const pending = <T>(): AnalyticsRead<T> => ({
  data: undefined,
  error: null,
  isPending: true,
});

function reads(
  overrides: Partial<PaymentAnalyticsReads> = {},
): PaymentAnalyticsReads {
  const base = ready(summary());
  return {
    currencies: base,
    intents: ready({ intents: [] }),
    providers: ready({ providers: [] }),
    statuses: ready({ statuses: [] }),
    summary: base,
    timeline: ready({ buckets: [], interval: "Week" }),
    ...overrides,
  };
}

const metric = (
  state: ReturnType<typeof mapPaymentAnalyticsState>,
  id: string,
) =>
  state.state === "ready"
    ? state.data.metrics.find((m) => m.id === id)?.metric
    : undefined;

describe("payment analytics mapping", () => {
  it("is loading until the summary settles", () => {
    expect(
      mapPaymentAnalyticsState(reads({ summary: pending() }), filters, range),
    ).toEqual({ state: "loading" });
  });

  it("shows a screen-level 403 with the backend permission", () => {
    const state = mapPaymentAnalyticsState(
      reads({
        summary: {
          data: undefined,
          error: new ApiError({
            kind: "forbidden",
            safeMessage: "Forbidden",
            status: 403,
          }),
          isPending: false,
        },
      }),
      filters,
      range,
    );
    expect(state).toMatchObject({
      permission: "payments.analytics.read",
      state: "forbidden",
    });
  });

  it("shows an error, never sample figures, when the summary fails", () => {
    const state = mapPaymentAnalyticsState(
      reads({
        summary: {
          data: undefined,
          error: new ApiError({
            kind: "server",
            safeMessage: "Payment analytics are unavailable.",
            status: 503,
          }),
          isPending: false,
        },
      }),
      filters,
      range,
    );
    expect(state).toEqual({
      message: "Payment analytics are unavailable.",
      state: "error",
    });
  });

  it("keeps an empty period distinct from zero amounts", () => {
    const state = mapPaymentAnalyticsState(reads(), filters, range);
    expect(metric(state, "transactions")).toMatchObject({
      state: "ready",
      value: "0",
    });
    expect(metric(state, "successful-volume")).toEqual({
      reason: "No payments in this period.",
      state: "unavailable",
    });
    expect(metric(state, "success-rate")).toMatchObject({
      state: "unavailable",
    });
  });

  it("never combines currencies and shows one reported currency", () => {
    const data = summary({
      currencies: [
        currency(USD, "USD", { successfulVolume: 99.99, transactionCount: 2 }),
        currency(NGN, "NGN", {
          averageSuccessfulTransactionValue: "1250.505",
          successfulVolume: 2501.01,
          transactionCount: 5,
        }),
      ],
      successRate: 71.43,
      successfulCount: 5,
      transactionCount: 7,
      unsuccessfulCount: 2,
    });
    const state = mapPaymentAnalyticsState(
      reads({ currencies: ready(data), summary: ready(data) }),
      filters,
      range,
    );
    if (state.state !== "ready") throw new Error("expected ready");
    expect(state.data.reportedCurrencyCode).toBe("NGN");
    expect(state.data.otherCurrencyCodes).toEqual(["USD"]);
    const successful = metric(state, "successful-volume");
    expect(successful).toMatchObject({
      exactValue: expect.stringMatching(/^NGN\s2,501\.01$/),
    });
    // Never summed with the USD row (which would read 2,601.00).
    expect(JSON.stringify(successful)).not.toContain("2,601");
    expect(metric(state, "transactions")).toMatchObject({
      context: "All currencies",
      value: "7",
    });
    expect(metric(state, "success-rate")).toMatchObject({ value: "71.43%" });
    // NGN 1,250.505 is an actual amount, rounded for display only.
    expect(metric(state, "average")).toMatchObject({
      context: "Rounded",
      exactValue: expect.stringMatching(/^NGN\s1,250\.51$/),
      value: "₦1,250.51",
    });
  });

  it("uses the requested currency's rows for charts and breakdowns", () => {
    const bucket = (
      currencyId: string,
      code: string,
    ): PaymentAnalyticsTimelineBucket => ({
      ...volumes,
      currencyCode: code,
      currencyId,
      periodEnd: "2026-11-01",
      periodStart: "2026-10-26",
      processingCount: 0,
      successfulCount: 3,
      successfulVolume: 3,
      transactionCount: 3,
      underpaidCount: 0,
      unsuccessfulCount: 0,
    });
    const data = summary({
      currencies: [currency(USD, "USD", { transactionCount: 1 })],
      transactionCount: 1,
    });
    const state = mapPaymentAnalyticsState(
      reads({
        currencies: ready(
          summary({
            currencies: [
              currency(NGN, "NGN", { transactionCount: 9 }),
              currency(USD, "USD", { transactionCount: 1 }),
            ],
          }),
        ),
        providers: ready({
          providers: [
            {
              ...volumes,
              averageSuccessfulTransactionValue: 0,
              currencyCode: "USD",
              currencyId: USD,
              paymentProviderId: PROVIDER,
              paymentProviderKey: "fixture",
              paymentProviderName: "FixturePay",
              processingCount: 0,
              successRate: 0,
              successfulCount: 0,
              transactionCount: 1,
              underpaidCount: 0,
              unsuccessfulCount: 0,
            },
          ],
        }),
        summary: ready(data),
        timeline: ready({
          buckets: [bucket(NGN, "NGN"), bucket(USD, "USD")],
          interval: "Week",
        }),
      }),
      { ...filters, currency: USD },
      range,
    );
    if (state.state !== "ready") throw new Error("expected ready");
    expect(state.data.reportedCurrencyCode).toBe("USD");
    expect(state.data.volumeTrend).toMatchObject({
      categories: ["26 Oct"],
      state: "ready",
    });
    // The week starts before the range; the drill-down is clamped to it.
    expect(state.data.periods?.[0]?.href).toBe(
      `/payments?range=custom&from=2026-11-01&to=2026-11-01&currencyId=${USD}`,
    );
    expect(state.data.providers).toMatchObject({
      rows: [
        {
          href: `/payments?range=custom&from=2026-11-01&to=2026-11-30&providerId=${PROVIDER}&currencyId=${USD}`,
          label: "FixturePay",
          // No completed payments: no rate rather than "0%".
          successRate: null,
        },
      ],
      state: "ready",
    });
  });

  it("links status segments to equivalently filtered transactions", () => {
    const data = summary({
      currencies: [currency(NGN, "NGN", { transactionCount: 4 })],
      transactionCount: 4,
    });
    const state = mapPaymentAnalyticsState(
      reads({
        summary: ready(data),
        statuses: ready({
          statuses: [
            {
              currencyCode: "NGN",
              currencyId: NGN,
              paymentStatus: "Failed",
              percentage: 25,
              totalAmount: 500,
              transactionCount: 1,
            },
            {
              currencyCode: "NGN",
              currencyId: NGN,
              paymentStatus: "Expired",
              percentage: 0,
              totalAmount: 0,
              transactionCount: 0,
            },
          ],
        }),
      }),
      { ...filters, intent: "Subscription" },
      range,
    );
    if (state.state !== "ready") throw new Error("expected ready");
    expect(state.data.statusBreakdown).toMatchObject({
      segments: [
        {
          href: `/payments?range=custom&from=2026-11-01&to=2026-11-30&currencyId=${NGN}&intent=Subscription&status=Failed`,
          label: "Failed",
          value: 1,
        },
      ],
      state: "ready",
    });
  });

  it("keeps a failed breakdown read distinct from an empty breakdown", () => {
    const state = mapPaymentAnalyticsState(
      reads({
        intents: {
          data: undefined,
          error: new ApiError({ kind: "server", safeMessage: "x" }),
          isPending: false,
        },
      }),
      filters,
      range,
    );
    if (state.state !== "ready") throw new Error("expected ready");
    expect(state.data.intents).toEqual({
      message: "The intent breakdown could not be loaded.",
      state: "error",
    });
    expect(state.data.providers).toEqual({ rows: [], state: "ready" });
  });

  it("derives currency options only from backend-reported currencies", () => {
    expect(
      mapCurrencyOptions(
        ready(summary({ currencies: [currency(NGN, "NGN")] })),
        "",
      ),
    ).toEqual({ options: [{ label: "NGN", value: NGN }], state: "ready" });
    expect(mapCurrencyOptions(pending(), "")).toEqual({ state: "loading" });
  });

  it("formats actual amounts without rescaling and labels display rounding", () => {
    const data = summary({
      currencies: [
        currency(NGN, "NGN", {
          averageSuccessfulTransactionValue: "1500.50",
          successfulVolume: "1500.50",
          transactionCount: 1,
        }),
      ],
      transactionCount: 1,
    });
    const state = mapPaymentAnalyticsState(
      reads({ currencies: ready(data), summary: ready(data) }),
      filters,
      range,
    );
    expect(metric(state, "successful-volume")).toMatchObject({
      exactValue: expect.stringMatching(/^NGN\s1,500\.50$/),
      value: "₦1,500.50",
    });
    // Two decimals in a two-decimal currency: shown as is, not "Rounded".
    expect(metric(state, "average")).not.toHaveProperty("context", "Rounded");
  });
});

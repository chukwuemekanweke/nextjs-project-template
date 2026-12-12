import type {
  AdminPaymentIntent,
  AdminPaymentStatus,
} from "@template/api-client/admin-payments";
import type {
  AdminChartData,
  AdminDonutData,
  AdminMetric,
  AdminReportingRange,
  UtcDateRange,
} from "@/components/admin-patterns";

/*
 * Payment analytics view model (CAF-FE-013). Figures come only from the
 * backend admin payment analytics reads; monetary amounts are actual
 * decimal currency amounts in one reported currency and are never combined
 * across currencies.
 */

export const PAYMENT_INTERVALS = ["day", "week", "month", "year"] as const;
export type PaymentInterval = (typeof PAYMENT_INTERVALS)[number];

export type PaymentAnalyticsFilters = Readonly<{
  range: AdminReportingRange;
  /** Inclusive UTC days used when `range` is "custom". */
  customRange: UtcDateRange;
  interval: PaymentInterval;
  /** Backend currency id, or "" for every reported currency. */
  currency: string;
  /** Payment provider id, or "" for all providers. */
  provider: string;
  intent: AdminPaymentIntent | "";
  status: AdminPaymentStatus | "";
}>;

export type PaymentBreakdownRow = Readonly<{
  id: string;
  label: string;
  count: number | null;
  /** Actual currency amount, as reported. */
  amount: number | string | null;
  currencyCode: string;
  successRate: string | null;
  /** Filtered payment transactions behind the row, when linkable. */
  href?: string;
}>;

/** A breakdown read: rows, or why there are none. */
export type PaymentBreakdownState =
  | Readonly<{ state: "ready"; rows: readonly PaymentBreakdownRow[] }>
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "error"; message: string }>
  | Readonly<{ state: "unavailable"; reason: string }>;

/** A timeline period and the transactions it covers. */
export type PaymentPeriodLink = Readonly<{ label: string; href: string }>;

export type PaymentAnalyticsModel = Readonly<{
  /**
   * Currency the monetary figures were reported in. It labels the data even
   * while a different `filters.currency` is still loading.
   */
  reportedCurrencyCode: string;
  reportingRange?: UtcDateRange;
  /** Shown when other currencies were reported but are not displayed. */
  otherCurrencyCodes?: readonly string[];
  /** True while figures for newly selected filters are still loading. */
  refreshing?: boolean;
  metrics: readonly Readonly<{
    id: string;
    label: string;
    metric: AdminMetric;
  }>[];
  /** Successful and failed volume per period (actual amounts, one currency). */
  volumeTrend: AdminChartData;
  /** Successful, unsuccessful and processing counts per period. */
  countTrend?: AdminChartData;
  /** Transaction counts by backend payment status. */
  statusBreakdown: AdminDonutData;
  providers: PaymentBreakdownState;
  intents: PaymentBreakdownState;
  /** Timeline periods (chart categories) with their transaction links. */
  periods?: readonly PaymentPeriodLink[];
  /** All transactions for the shown filters. */
  transactionsHref?: string;
}>;

export function parsePaymentInterval(
  value: string | null | undefined,
): PaymentInterval | undefined {
  return PAYMENT_INTERVALS.find((item) => item === value);
}

import type { SubscriptionAnalyticsOwnerType } from "@template/api-client/admin-subscription-analytics";
import type {
  AdminChartData,
  AdminChartSelection,
  AdminDonutData,
  AdminMetric,
  AdminReportingRange,
  UtcDateRange,
} from "@/components/admin-patterns";

/*
 * Subscription analytics view model (CAF-FE-017). Every figure comes from the
 * backend admin subscription analytics reads; counts, rates, percentages,
 * MRR and ARR are shown as reported and never recomputed. Revenue is an
 * actual decimal currency amount per currency (rounded for display only)
 * and is never combined across currencies.
 */

export const SUBSCRIPTION_ANALYTICS_INTERVALS = [
  "day",
  "week",
  "month",
  "year",
] as const;
export type SubscriptionAnalyticsIntervalFilter =
  (typeof SUBSCRIPTION_ANALYTICS_INTERVALS)[number];

export type SubscriptionAnalyticsFilters = Readonly<{
  range: AdminReportingRange;
  /** Inclusive UTC days used when `range` is "custom". */
  customRange: UtcDateRange;
  interval: SubscriptionAnalyticsIntervalFilter;
  /** Backend plan id, or "" for all plans. */
  plan: string;
  /** Billing-account owner type, or "" for all owners. */
  owner: SubscriptionAnalyticsOwnerType | "";
  /** Backend currency id (never an ISO code), or "" for every currency. */
  currency: string;
  /** Backend tenant id, or "" for every tenant. */
  tenant: string;
}>;

/** Currency directory metadata, keyed by backend currency id. */
export type SubscriptionAnalyticsCurrency = Readonly<{
  code: string;
  /** Authoritative decimal places; `null` when unknown (never guessed). */
  decimalPlaces: number | null;
}>;

/** Recurring revenue of one currency, already formatted. */
export type SubscriptionCurrencyRevenue = Readonly<{
  currencyId: string;
  currencyCode: string;
  mrr: string;
  arr: string;
}>;

export type SubscriptionAnalyticsModel = Readonly<{
  /**
   * Currency the MRR/ARR figures are reported in; "" when revenue is not
   * shown in exactly one currency.
   */
  reportedCurrencyCode: string;
  /**
   * The reported currency's display precision from the currency directory:
   * `undefined` when the directory is unavailable (`Intl`'s precision is
   * used), `null` when the platform has no authoritative precision (amounts
   * show their own digits). It never rescales an amount.
   */
  reportedCurrencyDecimalPlaces?: number | null;
  /** The inclusive UTC days the backend reported. */
  reportingRange?: UtcDateRange;
  /** Reporting period and metric definitions, in one line. */
  reportingNotice?: string;
  /**
   * Per-currency recurring revenue, when several currencies are reported and
   * none is selected (amounts are never summed across currencies).
   */
  currencyRevenues?: readonly SubscriptionCurrencyRevenue[];
  /** True while figures for newly selected filters are still loading. */
  refreshing?: boolean;
  metrics: readonly Readonly<{
    id: string;
    label: string;
    metric: AdminMetric;
    /** Opens the drill-down behind the figure. */
    onSelect?: () => void;
    selectLabel?: string;
  }>[];
  /** Active subscriptions at the end of each backend bucket. */
  activeTrend?: AdminChartData;
  /** MRR at the end of each bucket, as actual `reportedCurrencyCode` amounts. */
  mrrTrend: AdminChartData;
  lifecycleTrend: AdminChartData;
  renewalTrend: AdminChartData;
  /** Pending, reconciliation and failed-attempt counts from the renewals report. */
  renewalPipeline?: string;
  /** Active subscriptions per plan at the end of the period. */
  planBreakdown: AdminDonutData;
  /**
   * Latest lifecycle status at the end of the period of every filtered
   * subscription (backend statuses, counts and percentages).
   */
  statusBreakdown: AdminDonutData;
  /** Drill-down selections for the timeline charts (absent while stale). */
  activeSelection?: AdminChartSelection;
  lifecycleSelection?: AdminChartSelection;
  renewalSelection?: AdminChartSelection;
  /** The subscriptions list with the filters it supports. */
  subscriptionsHref?: string;
}>;

export function parseSubscriptionAnalyticsInterval(
  value: string | null | undefined,
): SubscriptionAnalyticsIntervalFilter | undefined {
  return SUBSCRIPTION_ANALYTICS_INTERVALS.find((item) => item === value);
}

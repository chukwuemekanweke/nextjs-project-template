import type { AdminBillingAccountOwnerType } from "../admin-subscriptions/contracts";

/*
 * Admin subscription analytics (`subscriptions.analytics.read`), verified
 * against backend `AdminSubscriptionAnalyticsController` and
 * `SubscriptionAnalyticsReadModelRepository`. `from`/`to` are inclusive
 * `DateOnly` UTC days ("2026-11-30"), never timestamps; omitted, they
 * default to the backend's last 30 days, and a range spans at most 366 days.
 *
 * Revenue (`mrr`, `arr`) is a decimal number of *minor* currency units per
 * currency (`SubscriptionRevenueMath`: yearly prices are divided by 12
 * without rounding, so values can carry fractional minor units). Currencies
 * are never converted or combined, and administrative (complimentary)
 * allocations are excluded by the backend. Convert minor units with the
 * currency directory's `minorUnitExponent` (never assume 2). Percentages
 * are 0-100 with two decimals; renewal success rates are `null` when no
 * renewal reached a terminal outcome (a real 0 means all were exhausted).
 * Counts are `long`.
 */

export const subscriptionAnalyticsIntervals = [
  "Day",
  "Week",
  "Month",
  "Year",
] as const;
export type SubscriptionAnalyticsInterval =
  (typeof subscriptionAnalyticsIntervals)[number];

/** `OwnerType` accepts the billing-account owner types only. */
export const subscriptionAnalyticsOwnerTypes = [
  "Stakeholder",
  "Tenant",
] as const satisfies readonly AdminBillingAccountOwnerType[];
export type SubscriptionAnalyticsOwnerType =
  (typeof subscriptionAnalyticsOwnerTypes)[number];

/** A decimal on the wire (minor units for money, percent for rates). */
export type SubscriptionAnalyticsDecimal = number | string;

export type SubscriptionAnalyticsQuery = {
  /** Inclusive UTC `DateOnly` ("2026-11-01"). */
  from?: string;
  /** Inclusive UTC `DateOnly` ("2026-11-30"). */
  to?: string;
  planId?: string;
  ownerType?: SubscriptionAnalyticsOwnerType;
  tenantId?: string;
  currencyId?: string;
};

export type SubscriptionAnalyticsTimelineQuery = SubscriptionAnalyticsQuery & {
  interval: SubscriptionAnalyticsInterval;
};

/** Recurring revenue in one currency (decimal minor units). */
export type SubscriptionAnalyticsRevenue = {
  currencyId: string;
  currencyCode: string;
  mrr: SubscriptionAnalyticsDecimal;
  /** Always `mrr * 12`, computed by the backend. */
  arr: SubscriptionAnalyticsDecimal;
};

/**
 * Counts at the end of the range (`active`, `pastDue`, `cancelAtPeriodEnd`)
 * or within it (`new`, `churned`, renewals). Churn excludes a subscription
 * replaced on the same billing account (a plan or currency switch).
 */
export type SubscriptionAnalyticsSummaryResponse = {
  from: string;
  to: string;
  /** Last instant of the range (ISO 8601). */
  snapshotAtUtc: string;
  activeSubscriptions: number;
  newSubscriptions: number;
  churnedSubscriptions: number;
  pastDueSubscriptions: number;
  cancelAtPeriodEndSubscriptions: number;
  successfulRenewals: number;
  failedRenewals: number;
  /**
   * successful / (successful + failed), percent; `null` without terminal
   * renewals. Check `=== null`: never coerce it to 0.
   */
  renewalSuccessRate: SubscriptionAnalyticsDecimal | null;
  /** One row per currency with recurring revenue; ordered by code. */
  revenues: SubscriptionAnalyticsRevenue[];
};

export type SubscriptionAnalyticsTimelineBucket = {
  periodStart: string;
  periodEnd: string;
  /** Active at the end of the bucket. */
  activeSubscriptions: number;
  newSubscriptions: number;
  churnedSubscriptions: number;
  successfulRenewals: number;
  failedRenewals: number;
  /** MRR/ARR at the end of the bucket, per currency. */
  revenues: SubscriptionAnalyticsRevenue[];
};

export type SubscriptionAnalyticsTimelineResponse = {
  interval: SubscriptionAnalyticsInterval | (string & {});
  buckets: SubscriptionAnalyticsTimelineBucket[];
};

export type SubscriptionAnalyticsRenewalsResponse = {
  successfulRenewals: number;
  failedRenewals: number;
  /** Failed payment attempts in the range, including later-recovered ones. */
  failedPaymentAttempts: number;
  /** Renewals currently pending, awaiting authorization, charging or retrying. */
  pendingRenewals: number;
  awaitingReconciliationRenewals: number;
  /** Percent; `null` without terminal renewals (never coerce it to 0). */
  successRate: SubscriptionAnalyticsDecimal | null;
};

/** Subscriptions active at the end of the range, by plan. */
export type SubscriptionAnalyticsPlan = {
  planId: string;
  planCode: string;
  planName: string;
  subscriptionCount: number;
  /** Share of the reported plans' subscriptions (percent). */
  percentage: SubscriptionAnalyticsDecimal;
};

export type SubscriptionAnalyticsPlansResponse = {
  plans: SubscriptionAnalyticsPlan[];
};

/** Latest lifecycle status at the end of the range, of every filtered subscription. */
export type SubscriptionAnalyticsStatus = {
  status: string;
  subscriptionCount: number;
  percentage: SubscriptionAnalyticsDecimal;
};

export type SubscriptionAnalyticsStatusesResponse = {
  statuses: SubscriptionAnalyticsStatus[];
};

const base = "/api/v1/admin/subscriptions/analytics";

export const adminSubscriptionAnalyticsOperations = {
  summary: { method: "GET", path: `${base}/summary` },
  timeline: { method: "GET", path: `${base}/timeline` },
  renewals: { method: "GET", path: `${base}/renewals` },
  plans: { method: "GET", path: `${base}/plans` },
  statuses: { method: "GET", path: `${base}/statuses` },
} as const;

export type SubscriptionAnalyticsReport =
  keyof typeof adminSubscriptionAnalyticsOperations;

/** Backend limit (`Subscriptions:Analytics:MaximumRangeDays`). */
export const SUBSCRIPTION_ANALYTICS_MAX_RANGE_DAYS = 366;

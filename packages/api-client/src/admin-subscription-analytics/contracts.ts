import type { AdminBillingAccountOwnerType } from "../admin-subscriptions/contracts";

/*
 * Admin subscription analytics (`subscriptions.analytics.read`), verified
 * against backend `AdminSubscriptionAnalyticsController` and
 * `SubscriptionAnalyticsReadModelRepository`. `from`/`to` are inclusive
 * `DateOnly` UTC days ("2026-11-30"), never timestamps; omitted, they
 * default to the backend's last 30 days, and a range spans at most 366 days.
 *
 * Revenue (`mrr`, `arr`) is an actual decimal currency amount per currency
 * (`SubscriptionRevenueMath`: yearly prices are divided by 12 without
 * rounding, so values can carry more fraction digits than the currency
 * shows; round only for display). Currencies are never converted or
 * combined, and administrative (complimentary) allocations are excluded by
 * the backend. The currency directory's `decimalPlaces` is display
 * precision only, never a scale to apply. Percentages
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

/** A decimal on the wire (actual currency amounts, percent for rates). */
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

/** Recurring revenue in one currency (actual decimal amounts). */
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

/*
 * Drill-downs (`subscriptions.analytics.read` *and* `subscriptions.read`):
 * the individual records behind a figure, selected by the backend with the
 * same predicates as the reports, so `totalCount` equals the figure for the
 * same filters. Membership is historical (decided at the end of the range,
 * or across it for `New`/`Churned` and renewals); each row's `status`,
 * cancellation and billing dates are current values. Pages are newest
 * first and cursor based (`nextCursor`, `limit` 1–100).
 */

export const subscriptionAnalyticsMetrics = [
  "Active",
  "New",
  "Churned",
  "PastDue",
  "CancelAtPeriodEnd",
  "Status",
] as const;
export type SubscriptionAnalyticsMetric =
  (typeof subscriptionAnalyticsMetrics)[number];

/** Lifecycle statuses accepted with `metric: "Status"` (backend `SubscriptionStatus`). */
export const subscriptionAnalyticsStatuses = [
  "Pending",
  "Scheduled",
  "Active",
  "Cancelled",
  "Expired",
] as const;
export type SubscriptionAnalyticsStatusName =
  (typeof subscriptionAnalyticsStatuses)[number];

export const subscriptionAnalyticsRenewalOutcomes = [
  "Successful",
  "Failed",
] as const;
export type SubscriptionAnalyticsRenewalOutcome =
  (typeof subscriptionAnalyticsRenewalOutcomes)[number];

export const SUBSCRIPTION_ANALYTICS_DRILL_DOWN_MAX_LIMIT = 100;

export type SubscriptionAnalyticsPageQuery = {
  cursor?: string;
  /** 1–100; the backend default is 20. */
  limit?: number;
};

export type SubscriptionAnalyticsSubscriptionsQuery =
  SubscriptionAnalyticsQuery &
    SubscriptionAnalyticsPageQuery & {
      metric: SubscriptionAnalyticsMetric;
      /** Required with `metric: "Status"`, rejected otherwise. */
      status?: SubscriptionAnalyticsStatusName;
    };

export type SubscriptionAnalyticsRenewalRecordsQuery =
  SubscriptionAnalyticsQuery &
    SubscriptionAnalyticsPageQuery & {
      outcome: SubscriptionAnalyticsRenewalOutcome;
    };

export type SubscriptionAnalyticsSubscription = {
  subscriptionId: string;
  tenantId: string;
  tenantName: string;
  billingAccountId: string;
  billingAccountOwnerType: AdminBillingAccountOwnerType | (string & {});
  stakeholderId: string | null;
  billingAccountDisplayName: string;
  planId: string;
  planCode: string;
  planName: string;
  /** Current lifecycle status. */
  status: string;
  currencyId: string;
  currencyCode: string;
  /**
   * Actual price of the period that was effective at the end of the
   * range; `null` when none was. Nominal (not revenue) when `isComplimentary`.
   */
  recurringPrice: SubscriptionAnalyticsDecimal | null;
  billingInterval: string | null;
  /** An administrative allocation: excluded from MRR and ARR. */
  isComplimentary: boolean;
  createdAtUtc: string;
  entitlementStartUtc: string | null;
  entitlementEndUtc: string | null;
  currentPeriodEndUtc: string | null;
  nextBillingAtUtc: string | null;
  autoRenew: boolean;
  cancelAtPeriodEnd: boolean;
  cancellationRequestedAtUtc: string | null;
  cancelledAtUtc: string | null;
  endedAtUtc: string | null;
};

export type SubscriptionAnalyticsSubscriptionsResponse = {
  from: string;
  to: string;
  snapshotAtUtc: string;
  metric: SubscriptionAnalyticsMetric | (string & {});
  status: string | null;
  /** The whole population; equals the matching figure. */
  totalCount: number;
  items: SubscriptionAnalyticsSubscription[];
  nextCursor: string | null;
};

/** One renewal event (not a unique subscription). */
export type SubscriptionAnalyticsRenewalRecord = {
  renewalId: string;
  subscriptionId: string;
  tenantId: string;
  tenantName: string;
  billingAccountOwnerType: AdminBillingAccountOwnerType | (string & {});
  stakeholderId: string | null;
  billingAccountDisplayName: string;
  planId: string;
  planCode: string;
  planName: string;
  /** Actual amount in `currencyCode`. */
  expectedPrice: SubscriptionAnalyticsDecimal;
  currencyId: string;
  currencyCode: string;
  billingInterval: string;
  outcome: SubscriptionAnalyticsRenewalOutcome | (string & {});
  /** Scheduled renewal date: the start of the period being renewed. */
  targetPeriodStartUtc: string;
  targetPeriodEndUtc: string;
  /** When the renewal reached its outcome (processed). */
  completedAtUtc: string;
  attemptCount: number;
  /** Latest failed attempt; failed renewals only. */
  failureCode: string | null;
  failureReason: string | null;
  paymentTransactionId: string | null;
  paymentReference: string | null;
};

export type SubscriptionAnalyticsRenewalRecordsResponse = {
  from: string;
  to: string;
  outcome: SubscriptionAnalyticsRenewalOutcome | (string & {});
  /** The whole population; equals the matching renewal count. */
  totalCount: number;
  items: SubscriptionAnalyticsRenewalRecord[];
  nextCursor: string | null;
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

export const adminSubscriptionAnalyticsDrillDownOperations = {
  subscriptions: { method: "GET", path: `${base}/subscriptions` },
  renewalRecords: { method: "GET", path: `${base}/renewal-records` },
} as const;

/** Backend limit (`Subscriptions:Analytics:MaximumRangeDays`). */
export const SUBSCRIPTION_ANALYTICS_MAX_RANGE_DAYS = 366;

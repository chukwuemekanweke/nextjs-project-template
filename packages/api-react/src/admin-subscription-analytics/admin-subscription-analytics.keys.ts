import type {
  SubscriptionAnalyticsQuery,
  SubscriptionAnalyticsRenewalRecordsQuery,
  SubscriptionAnalyticsSubscriptionsQuery,
  SubscriptionAnalyticsTimelineQuery,
} from "@template/api-client/admin-subscription-analytics";

/**
 * Each report is keyed by its own normalized filters, so changing any filter
 * (range, plan, owner type, tenant, currency or the timeline interval)
 * refetches the affected reports and never mixes reporting periods.
 */
export const subscriptionAnalyticsKeys = {
  all: ["admin-subscription-analytics"] as const,
  summary: (query: SubscriptionAnalyticsQuery) =>
    [...subscriptionAnalyticsKeys.all, "summary", normalize(query)] as const,
  timeline: (query: SubscriptionAnalyticsTimelineQuery) =>
    [...subscriptionAnalyticsKeys.all, "timeline", normalize(query)] as const,
  renewals: (query: SubscriptionAnalyticsQuery) =>
    [...subscriptionAnalyticsKeys.all, "renewals", normalize(query)] as const,
  plans: (query: SubscriptionAnalyticsQuery) =>
    [...subscriptionAnalyticsKeys.all, "plans", normalize(query)] as const,
  statuses: (query: SubscriptionAnalyticsQuery) =>
    [...subscriptionAnalyticsKeys.all, "statuses", normalize(query)] as const,
  /**
   * Drill-down pages: the metric (and status), the range, every filter, the
   * cursor and the page size are all part of the key, so a different figure
   * or page is never served from another one's cache entry.
   */
  subscriptions: (query: SubscriptionAnalyticsSubscriptionsQuery) =>
    [
      ...subscriptionAnalyticsKeys.all,
      "drill-down",
      "subscriptions",
      normalize(query),
    ] as const,
  renewalRecords: (query: SubscriptionAnalyticsRenewalRecordsQuery) =>
    [
      ...subscriptionAnalyticsKeys.all,
      "drill-down",
      "renewal-records",
      normalize(query),
    ] as const,
};

/** Drops unset filters so `{}` and `{ planId: undefined }` share a key. */
function normalize<T extends object>(query: T): T {
  return Object.fromEntries(
    Object.entries(query).filter(
      ([, value]) => value !== undefined && value !== "",
    ),
  ) as T;
}

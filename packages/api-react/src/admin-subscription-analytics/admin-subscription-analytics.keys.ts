import type {
  SubscriptionAnalyticsQuery,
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
};

/** Drops unset filters so `{}` and `{ planId: undefined }` share a key. */
function normalize<T extends SubscriptionAnalyticsQuery>(query: T): T {
  return Object.fromEntries(
    Object.entries(query).filter(
      ([, value]) => value !== undefined && value !== "",
    ),
  ) as T;
}

import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  SubscriptionAnalyticsQuery,
  SubscriptionAnalyticsTimelineQuery,
} from "./contracts";
import {
  getSubscriptionAnalyticsPlans,
  getSubscriptionAnalyticsRenewals,
  getSubscriptionAnalyticsStatuses,
  getSubscriptionAnalyticsSummary,
  getSubscriptionAnalyticsTimeline,
} from "./operations";

export function createAdminSubscriptionAnalyticsClient(
  transport: ApiTransport,
) {
  return {
    summary: (
      query: SubscriptionAnalyticsQuery,
      options?: ApiOperationOptions,
    ) => getSubscriptionAnalyticsSummary(transport, query, options),
    timeline: (
      query: SubscriptionAnalyticsTimelineQuery,
      options?: ApiOperationOptions,
    ) => getSubscriptionAnalyticsTimeline(transport, query, options),
    renewals: (
      query: SubscriptionAnalyticsQuery,
      options?: ApiOperationOptions,
    ) => getSubscriptionAnalyticsRenewals(transport, query, options),
    plans: (query: SubscriptionAnalyticsQuery, options?: ApiOperationOptions) =>
      getSubscriptionAnalyticsPlans(transport, query, options),
    statuses: (
      query: SubscriptionAnalyticsQuery,
      options?: ApiOperationOptions,
    ) => getSubscriptionAnalyticsStatuses(transport, query, options),
  };
}

export type AdminSubscriptionAnalyticsClient = ReturnType<
  typeof createAdminSubscriptionAnalyticsClient
>;

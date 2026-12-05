import {
  adminSubscriptionAnalyticsOperations as operations,
  type AdminSubscriptionAnalyticsClient,
  type SubscriptionAnalyticsQuery,
  type SubscriptionAnalyticsTimelineQuery,
} from "@template/api-client/admin-subscription-analytics";
import { keepPreviousData } from "@tanstack/react-query";
import { getQueryOptions } from "../query-client/get-query-options";
import { subscriptionAnalyticsKeys as keys } from "./admin-subscription-analytics.keys";

/*
 * Reports keep the previous figures while a new filter loads
 * (`placeholderData`), so a refresh never flashes an empty screen; callers
 * label placeholder data with `isPlaceholderData`. A failed read stays an
 * error: nothing here substitutes sample data.
 */

export const subscriptionAnalyticsSummaryQueryOptions = (
  client: AdminSubscriptionAnalyticsClient,
  query: SubscriptionAnalyticsQuery,
) =>
  getQueryOptions(operations.summary, {
    placeholderData: keepPreviousData,
    queryKey: keys.summary(query),
    queryFn: ({ signal }) => client.summary(query, { signal }),
  });

export const subscriptionAnalyticsTimelineQueryOptions = (
  client: AdminSubscriptionAnalyticsClient,
  query: SubscriptionAnalyticsTimelineQuery,
) =>
  getQueryOptions(operations.timeline, {
    placeholderData: keepPreviousData,
    queryKey: keys.timeline(query),
    queryFn: ({ signal }) => client.timeline(query, { signal }),
  });

export const subscriptionAnalyticsRenewalsQueryOptions = (
  client: AdminSubscriptionAnalyticsClient,
  query: SubscriptionAnalyticsQuery,
) =>
  getQueryOptions(operations.renewals, {
    placeholderData: keepPreviousData,
    queryKey: keys.renewals(query),
    queryFn: ({ signal }) => client.renewals(query, { signal }),
  });

export const subscriptionAnalyticsPlansQueryOptions = (
  client: AdminSubscriptionAnalyticsClient,
  query: SubscriptionAnalyticsQuery,
) =>
  getQueryOptions(operations.plans, {
    placeholderData: keepPreviousData,
    queryKey: keys.plans(query),
    queryFn: ({ signal }) => client.plans(query, { signal }),
  });

export const subscriptionAnalyticsStatusesQueryOptions = (
  client: AdminSubscriptionAnalyticsClient,
  query: SubscriptionAnalyticsQuery,
) =>
  getQueryOptions(operations.statuses, {
    placeholderData: keepPreviousData,
    queryKey: keys.statuses(query),
    queryFn: ({ signal }) => client.statuses(query, { signal }),
  });

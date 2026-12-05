import {
  adminSubscriptionAnalyticsDrillDownOperations as drillDownOperations,
  adminSubscriptionAnalyticsOperations as operations,
  type AdminSubscriptionAnalyticsClient,
  type SubscriptionAnalyticsQuery,
  type SubscriptionAnalyticsRenewalRecordsQuery,
  type SubscriptionAnalyticsSubscriptionsQuery,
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

/*
 * Drill-down pages run only while their dialog is open (`enabled`) and keep
 * no placeholder: a different figure, or the next page, shows its own
 * loading state rather than the previous records.
 */

export type SubscriptionAnalyticsDrillDownOptions = Readonly<{
  enabled?: boolean;
}>;

export const subscriptionAnalyticsSubscriptionsQueryOptions = (
  client: AdminSubscriptionAnalyticsClient,
  query: SubscriptionAnalyticsSubscriptionsQuery,
  { enabled = true }: SubscriptionAnalyticsDrillDownOptions = {},
) =>
  getQueryOptions(drillDownOperations.subscriptions, {
    enabled,
    queryKey: keys.subscriptions(query),
    queryFn: ({ signal }) => client.subscriptions(query, { signal }),
  });

export const subscriptionAnalyticsRenewalRecordsQueryOptions = (
  client: AdminSubscriptionAnalyticsClient,
  query: SubscriptionAnalyticsRenewalRecordsQuery,
  { enabled = true }: SubscriptionAnalyticsDrillDownOptions = {},
) =>
  getQueryOptions(drillDownOperations.renewalRecords, {
    enabled,
    queryKey: keys.renewalRecords(query),
    queryFn: ({ signal }) => client.renewalRecords(query, { signal }),
  });

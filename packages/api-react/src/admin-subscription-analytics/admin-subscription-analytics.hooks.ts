"use client";

import type {
  SubscriptionAnalyticsQuery,
  SubscriptionAnalyticsRenewalRecordsQuery,
  SubscriptionAnalyticsSubscriptionsQuery,
  SubscriptionAnalyticsTimelineQuery,
} from "@template/api-client/admin-subscription-analytics";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  type SubscriptionAnalyticsDrillDownOptions,
  subscriptionAnalyticsPlansQueryOptions,
  subscriptionAnalyticsRenewalRecordsQueryOptions,
  subscriptionAnalyticsSubscriptionsQueryOptions,
  subscriptionAnalyticsRenewalsQueryOptions,
  subscriptionAnalyticsStatusesQueryOptions,
  subscriptionAnalyticsSummaryQueryOptions,
  subscriptionAnalyticsTimelineQueryOptions,
} from "./admin-subscription-analytics.queries";

export const useSubscriptionAnalyticsSummary = (
  query: SubscriptionAnalyticsQuery,
) =>
  useQuery(
    subscriptionAnalyticsSummaryQueryOptions(
      useApiClient().adminSubscriptionAnalytics,
      query,
    ),
  );

export const useSubscriptionAnalyticsTimeline = (
  query: SubscriptionAnalyticsTimelineQuery,
) =>
  useQuery(
    subscriptionAnalyticsTimelineQueryOptions(
      useApiClient().adminSubscriptionAnalytics,
      query,
    ),
  );

export const useSubscriptionAnalyticsRenewals = (
  query: SubscriptionAnalyticsQuery,
) =>
  useQuery(
    subscriptionAnalyticsRenewalsQueryOptions(
      useApiClient().adminSubscriptionAnalytics,
      query,
    ),
  );

export const useSubscriptionAnalyticsPlans = (
  query: SubscriptionAnalyticsQuery,
) =>
  useQuery(
    subscriptionAnalyticsPlansQueryOptions(
      useApiClient().adminSubscriptionAnalytics,
      query,
    ),
  );

export const useSubscriptionAnalyticsStatuses = (
  query: SubscriptionAnalyticsQuery,
) =>
  useQuery(
    subscriptionAnalyticsStatusesQueryOptions(
      useApiClient().adminSubscriptionAnalytics,
      query,
    ),
  );

/** The subscriptions behind one figure; pass `enabled: false` while closed. */
export const useSubscriptionAnalyticsSubscriptions = (
  query: SubscriptionAnalyticsSubscriptionsQuery,
  options?: SubscriptionAnalyticsDrillDownOptions,
) =>
  useQuery(
    subscriptionAnalyticsSubscriptionsQueryOptions(
      useApiClient().adminSubscriptionAnalytics,
      query,
      options,
    ),
  );

/** The renewal events behind a renewal count; pass `enabled: false` while closed. */
export const useSubscriptionAnalyticsRenewalRecords = (
  query: SubscriptionAnalyticsRenewalRecordsQuery,
  options?: SubscriptionAnalyticsDrillDownOptions,
) =>
  useQuery(
    subscriptionAnalyticsRenewalRecordsQueryOptions(
      useApiClient().adminSubscriptionAnalytics,
      query,
      options,
    ),
  );

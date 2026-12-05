"use client";

import type {
  SubscriptionAnalyticsQuery,
  SubscriptionAnalyticsTimelineQuery,
} from "@template/api-client/admin-subscription-analytics";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  subscriptionAnalyticsPlansQueryOptions,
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

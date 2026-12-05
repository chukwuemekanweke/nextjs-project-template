import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminSubscriptionAnalyticsDrillDownOperations as drillDownOperations,
  adminSubscriptionAnalyticsOperations as operations,
  type SubscriptionAnalyticsPlansResponse,
  type SubscriptionAnalyticsQuery,
  type SubscriptionAnalyticsRenewalRecordsQuery,
  type SubscriptionAnalyticsRenewalRecordsResponse,
  type SubscriptionAnalyticsRenewalsResponse,
  type SubscriptionAnalyticsSubscriptionsQuery,
  type SubscriptionAnalyticsSubscriptionsResponse,
  type SubscriptionAnalyticsStatusesResponse,
  type SubscriptionAnalyticsSummaryResponse,
  type SubscriptionAnalyticsTimelineQuery,
  type SubscriptionAnalyticsTimelineResponse,
} from "./contracts";

/** Backend query names (PascalCase, bound by ASP.NET `[FromQuery]`). */
export function subscriptionAnalyticsQueryParams(
  query: SubscriptionAnalyticsQuery,
) {
  return {
    CurrencyId: query.currencyId,
    From: query.from,
    OwnerType: query.ownerType,
    PlanId: query.planId,
    TenantId: query.tenantId,
    To: query.to,
  };
}

export const getSubscriptionAnalyticsSummary = (
  client: ApiTransport,
  query: SubscriptionAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<SubscriptionAnalyticsSummaryResponse>({
    ...operations.summary,
    ...options,
    query: subscriptionAnalyticsQueryParams(query),
  });

export const getSubscriptionAnalyticsTimeline = (
  client: ApiTransport,
  query: SubscriptionAnalyticsTimelineQuery,
  options?: ApiOperationOptions,
) =>
  client.request<SubscriptionAnalyticsTimelineResponse>({
    ...operations.timeline,
    ...options,
    query: {
      ...subscriptionAnalyticsQueryParams(query),
      Interval: query.interval,
    },
  });

export const getSubscriptionAnalyticsRenewals = (
  client: ApiTransport,
  query: SubscriptionAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<SubscriptionAnalyticsRenewalsResponse>({
    ...operations.renewals,
    ...options,
    query: subscriptionAnalyticsQueryParams(query),
  });

export const getSubscriptionAnalyticsPlans = (
  client: ApiTransport,
  query: SubscriptionAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<SubscriptionAnalyticsPlansResponse>({
    ...operations.plans,
    ...options,
    query: subscriptionAnalyticsQueryParams(query),
  });

export const getSubscriptionAnalyticsStatuses = (
  client: ApiTransport,
  query: SubscriptionAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<SubscriptionAnalyticsStatusesResponse>({
    ...operations.statuses,
    ...options,
    query: subscriptionAnalyticsQueryParams(query),
  });

export const listSubscriptionAnalyticsSubscriptions = (
  client: ApiTransport,
  query: SubscriptionAnalyticsSubscriptionsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<SubscriptionAnalyticsSubscriptionsResponse>({
    ...drillDownOperations.subscriptions,
    ...options,
    query: {
      ...subscriptionAnalyticsQueryParams(query),
      Cursor: query.cursor,
      Limit: query.limit,
      Metric: query.metric,
      Status: query.status,
    },
  });

export const listSubscriptionAnalyticsRenewalRecords = (
  client: ApiTransport,
  query: SubscriptionAnalyticsRenewalRecordsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<SubscriptionAnalyticsRenewalRecordsResponse>({
    ...drillDownOperations.renewalRecords,
    ...options,
    query: {
      ...subscriptionAnalyticsQueryParams(query),
      Cursor: query.cursor,
      Limit: query.limit,
      Outcome: query.outcome,
    },
  });

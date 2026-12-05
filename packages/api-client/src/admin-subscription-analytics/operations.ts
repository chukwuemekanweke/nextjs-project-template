import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminSubscriptionAnalyticsOperations as operations,
  type SubscriptionAnalyticsPlansResponse,
  type SubscriptionAnalyticsQuery,
  type SubscriptionAnalyticsRenewalsResponse,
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

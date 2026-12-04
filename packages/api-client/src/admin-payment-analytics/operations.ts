import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminPaymentAnalyticsOperations as operations,
  type PaymentAnalyticsIntentsResponse,
  type PaymentAnalyticsProvidersResponse,
  type PaymentAnalyticsQuery,
  type PaymentAnalyticsStatusesResponse,
  type PaymentAnalyticsSummaryResponse,
  type PaymentAnalyticsTimelineQuery,
  type PaymentAnalyticsTimelineResponse,
} from "./contracts";

/** Backend query names (PascalCase, bound by ASP.NET `[FromQuery]`). */
export function paymentAnalyticsQueryParams(query: PaymentAnalyticsQuery) {
  return {
    CurrencyId: query.currencyId,
    From: query.from,
    PaymentIntent: query.paymentIntent,
    PaymentProviderId: query.paymentProviderId,
    PaymentStatus: query.paymentStatus,
    TenantId: query.tenantId,
    To: query.to,
  };
}

export const getPaymentAnalyticsSummary = (
  client: ApiTransport,
  query: PaymentAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<PaymentAnalyticsSummaryResponse>({
    ...operations.summary,
    ...options,
    query: paymentAnalyticsQueryParams(query),
  });

export const getPaymentAnalyticsTimeline = (
  client: ApiTransport,
  query: PaymentAnalyticsTimelineQuery,
  options?: ApiOperationOptions,
) =>
  client.request<PaymentAnalyticsTimelineResponse>({
    ...operations.timeline,
    ...options,
    query: { ...paymentAnalyticsQueryParams(query), Interval: query.interval },
  });

export const getPaymentAnalyticsStatuses = (
  client: ApiTransport,
  query: PaymentAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<PaymentAnalyticsStatusesResponse>({
    ...operations.statuses,
    ...options,
    query: paymentAnalyticsQueryParams(query),
  });

export const getPaymentAnalyticsProviders = (
  client: ApiTransport,
  query: PaymentAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<PaymentAnalyticsProvidersResponse>({
    ...operations.providers,
    ...options,
    query: paymentAnalyticsQueryParams(query),
  });

export const getPaymentAnalyticsIntents = (
  client: ApiTransport,
  query: PaymentAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<PaymentAnalyticsIntentsResponse>({
    ...operations.intents,
    ...options,
    query: paymentAnalyticsQueryParams(query),
  });

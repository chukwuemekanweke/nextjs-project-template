"use client";

import type {
  PaymentAnalyticsQuery,
  PaymentAnalyticsTimelineQuery,
} from "@template/api-client/admin-payment-analytics";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  paymentAnalyticsIntentsQueryOptions,
  paymentAnalyticsProvidersQueryOptions,
  paymentAnalyticsStatusesQueryOptions,
  paymentAnalyticsSummaryQueryOptions,
  paymentAnalyticsTimelineQueryOptions,
} from "./admin-payment-analytics.queries";

export const usePaymentAnalyticsSummary = (query: PaymentAnalyticsQuery) =>
  useQuery(
    paymentAnalyticsSummaryQueryOptions(
      useApiClient().adminPaymentAnalytics,
      query,
    ),
  );

export const usePaymentAnalyticsTimeline = (
  query: PaymentAnalyticsTimelineQuery,
) =>
  useQuery(
    paymentAnalyticsTimelineQueryOptions(
      useApiClient().adminPaymentAnalytics,
      query,
    ),
  );

export const usePaymentAnalyticsStatuses = (query: PaymentAnalyticsQuery) =>
  useQuery(
    paymentAnalyticsStatusesQueryOptions(
      useApiClient().adminPaymentAnalytics,
      query,
    ),
  );

export const usePaymentAnalyticsProviders = (query: PaymentAnalyticsQuery) =>
  useQuery(
    paymentAnalyticsProvidersQueryOptions(
      useApiClient().adminPaymentAnalytics,
      query,
    ),
  );

export const usePaymentAnalyticsIntents = (query: PaymentAnalyticsQuery) =>
  useQuery(
    paymentAnalyticsIntentsQueryOptions(
      useApiClient().adminPaymentAnalytics,
      query,
    ),
  );

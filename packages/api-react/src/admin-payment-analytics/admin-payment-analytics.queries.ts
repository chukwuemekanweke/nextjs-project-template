import {
  adminPaymentAnalyticsOperations as operations,
  type AdminPaymentAnalyticsClient,
  type PaymentAnalyticsQuery,
  type PaymentAnalyticsTimelineQuery,
} from "@template/api-client/admin-payment-analytics";
import { keepPreviousData } from "@tanstack/react-query";
import { getQueryOptions } from "../query-client/get-query-options";
import { paymentAnalyticsKeys as keys } from "./admin-payment-analytics.keys";

/*
 * Reports keep the previous figures while a new filter loads
 * (`placeholderData`), so a refresh never flashes an empty screen; callers
 * label placeholder data with `isPlaceholderData`.
 */

export const paymentAnalyticsSummaryQueryOptions = (
  client: AdminPaymentAnalyticsClient,
  query: PaymentAnalyticsQuery,
) =>
  getQueryOptions(operations.summary, {
    placeholderData: keepPreviousData,
    queryKey: keys.summary(query),
    queryFn: ({ signal }) => client.summary(query, { signal }),
  });

export const paymentAnalyticsTimelineQueryOptions = (
  client: AdminPaymentAnalyticsClient,
  query: PaymentAnalyticsTimelineQuery,
) =>
  getQueryOptions(operations.timeline, {
    placeholderData: keepPreviousData,
    queryKey: keys.timeline(query),
    queryFn: ({ signal }) => client.timeline(query, { signal }),
  });

export const paymentAnalyticsStatusesQueryOptions = (
  client: AdminPaymentAnalyticsClient,
  query: PaymentAnalyticsQuery,
) =>
  getQueryOptions(operations.statuses, {
    placeholderData: keepPreviousData,
    queryKey: keys.statuses(query),
    queryFn: ({ signal }) => client.statuses(query, { signal }),
  });

export const paymentAnalyticsProvidersQueryOptions = (
  client: AdminPaymentAnalyticsClient,
  query: PaymentAnalyticsQuery,
) =>
  getQueryOptions(operations.providers, {
    placeholderData: keepPreviousData,
    queryKey: keys.providers(query),
    queryFn: ({ signal }) => client.providers(query, { signal }),
  });

export const paymentAnalyticsIntentsQueryOptions = (
  client: AdminPaymentAnalyticsClient,
  query: PaymentAnalyticsQuery,
) =>
  getQueryOptions(operations.intents, {
    placeholderData: keepPreviousData,
    queryKey: keys.intents(query),
    queryFn: ({ signal }) => client.intents(query, { signal }),
  });

import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  PaymentAnalyticsQuery,
  PaymentAnalyticsTimelineQuery,
} from "./contracts";
import {
  getPaymentAnalyticsIntents,
  getPaymentAnalyticsProviders,
  getPaymentAnalyticsStatuses,
  getPaymentAnalyticsSummary,
  getPaymentAnalyticsTimeline,
} from "./operations";

export function createAdminPaymentAnalyticsClient(transport: ApiTransport) {
  return {
    summary: (query: PaymentAnalyticsQuery, options?: ApiOperationOptions) =>
      getPaymentAnalyticsSummary(transport, query, options),
    timeline: (
      query: PaymentAnalyticsTimelineQuery,
      options?: ApiOperationOptions,
    ) => getPaymentAnalyticsTimeline(transport, query, options),
    statuses: (query: PaymentAnalyticsQuery, options?: ApiOperationOptions) =>
      getPaymentAnalyticsStatuses(transport, query, options),
    providers: (query: PaymentAnalyticsQuery, options?: ApiOperationOptions) =>
      getPaymentAnalyticsProviders(transport, query, options),
    intents: (query: PaymentAnalyticsQuery, options?: ApiOperationOptions) =>
      getPaymentAnalyticsIntents(transport, query, options),
  };
}

export type AdminPaymentAnalyticsClient = ReturnType<
  typeof createAdminPaymentAnalyticsClient
>;

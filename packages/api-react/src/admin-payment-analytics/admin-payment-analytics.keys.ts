import type {
  PaymentAnalyticsQuery,
  PaymentAnalyticsTimelineQuery,
} from "@template/api-client/admin-payment-analytics";

/**
 * Each report is keyed by its own normalized filters, so changing a filter
 * refetches only the affected reports and never mixes reporting periods.
 */
export const paymentAnalyticsKeys = {
  all: ["admin-payment-analytics"] as const,
  summary: (query: PaymentAnalyticsQuery) =>
    [...paymentAnalyticsKeys.all, "summary", normalize(query)] as const,
  timeline: (query: PaymentAnalyticsTimelineQuery) =>
    [...paymentAnalyticsKeys.all, "timeline", normalize(query)] as const,
  statuses: (query: PaymentAnalyticsQuery) =>
    [...paymentAnalyticsKeys.all, "statuses", normalize(query)] as const,
  providers: (query: PaymentAnalyticsQuery) =>
    [...paymentAnalyticsKeys.all, "providers", normalize(query)] as const,
  intents: (query: PaymentAnalyticsQuery) =>
    [...paymentAnalyticsKeys.all, "intents", normalize(query)] as const,
};

/** Drops unset filters so `{}` and `{ currencyId: undefined }` share a key. */
function normalize<T extends PaymentAnalyticsQuery>(query: T): T {
  return Object.fromEntries(
    Object.entries(query).filter(
      ([, value]) => value !== undefined && value !== "",
    ),
  ) as T;
}

import {
  isValidUtcDateRange,
  parseAdminRangePreset,
  resolveUtcRange,
  type UtcDateRange,
} from "@/components/admin-patterns";
import type { PaymentAnalyticsQuery } from "@template/api-client/admin-payment-analytics";
import {
  parsePaymentIntent,
  parsePaymentStatus,
} from "../admin-payments/payments-model";
import {
  parsePaymentInterval,
  type PaymentAnalyticsFilters,
} from "./payment-analytics-model";

/*
 * URL state for `/analytics/payments`. Parameter names match the payment
 * transactions list (`range`, `from`, `to`, `currencyId`, `providerId`,
 * `intent`, `status`) so a drill-down link carries the same meaning. Reporting
 * days are inclusive UTC `DateOnly` values and are sent to the analytics API
 * unchanged.
 */

type SearchParamsReader = Readonly<{ get(name: string): string | null }>;

/** Backend limit (`Payments:Analytics:MaximumRangeDays`). */
export const PAYMENT_ANALYTICS_MAX_RANGE_DAYS = 366;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 86_400_000;

const guidOrEmpty = (value: string | null) =>
  value && GUID.test(value.trim()) ? value.trim() : "";

export function readPaymentAnalyticsFilters(
  params: SearchParamsReader,
  now = new Date(),
): PaymentAnalyticsFilters {
  const candidate = {
    end: params.get("to") ?? "",
    start: params.get("from") ?? "",
  };
  const customValid = isValidAnalyticsRange(candidate);
  const range =
    params.get("range") === "custom" && customValid
      ? "custom"
      : (parseAdminRangePreset(params.get("range")) ?? "30d");
  return {
    currency: guidOrEmpty(params.get("currencyId")),
    customRange: customValid ? candidate : resolveUtcRange("30d", now),
    intent: parsePaymentIntent(params.get("intent") ?? ""),
    interval: parsePaymentInterval(params.get("interval")) ?? "day",
    provider: guidOrEmpty(params.get("providerId")),
    range,
    status: parsePaymentStatus(params.get("status") ?? ""),
  };
}

export function serializePaymentAnalyticsFilters(
  filters: PaymentAnalyticsFilters,
): string {
  const params = new URLSearchParams();
  params.set("range", filters.range);
  if (filters.range === "custom") {
    params.set("from", filters.customRange.start);
    params.set("to", filters.customRange.end);
  }
  if (filters.interval !== "day") params.set("interval", filters.interval);
  if (filters.currency) params.set("currencyId", filters.currency);
  if (filters.provider) params.set("providerId", filters.provider);
  if (filters.intent) params.set("intent", filters.intent);
  if (filters.status) params.set("status", filters.status);
  return params.toString();
}

export function selectedPaymentAnalyticsRange(
  filters: Pick<PaymentAnalyticsFilters, "customRange" | "range">,
  now = new Date(),
): UtcDateRange {
  return filters.range === "custom"
    ? filters.customRange
    : resolveUtcRange(filters.range, now);
}

/** Valid ISO days, ordered, and within the backend's maximum span. */
export function isValidAnalyticsRange(range: UtcDateRange): boolean {
  if (!isValidUtcDateRange(range)) return false;
  const days =
    (Date.parse(`${range.end}T00:00:00Z`) -
      Date.parse(`${range.start}T00:00:00Z`)) /
      DAY_MS +
    1;
  return days <= PAYMENT_ANALYTICS_MAX_RANGE_DAYS;
}

/** The analytics request for the filters; `from`/`to` stay `DateOnly`. */
export function paymentAnalyticsQuery(
  filters: PaymentAnalyticsFilters,
  now = new Date(),
): PaymentAnalyticsQuery {
  const range = selectedPaymentAnalyticsRange(filters, now);
  return {
    currencyId: filters.currency || undefined,
    from: range.start,
    paymentIntent: filters.intent || undefined,
    paymentProviderId: filters.provider || undefined,
    paymentStatus: filters.status || undefined,
    to: range.end,
  };
}

export type PaymentTransactionsLink = Readonly<{
  range: UtcDateRange;
  currencyId?: string;
  providerId?: string;
  intent?: string;
  status?: string;
}>;

/**
 * A `/payments` link with the same inclusive UTC days and filters. The
 * transactions list turns `from`/`to` into `[from 00:00Z, to + 1 day 00:00Z)`
 * timestamps, exactly the analytics reporting window. Only parameters the
 * transactions list understands are written.
 */
export function paymentTransactionsHref(link: PaymentTransactionsLink): string {
  const params = new URLSearchParams();
  params.set("range", "custom");
  params.set("from", link.range.start);
  params.set("to", link.range.end);
  if (link.providerId) params.set("providerId", link.providerId);
  if (link.currencyId) params.set("currencyId", link.currencyId);
  const intent = parsePaymentIntent(link.intent ?? "");
  if (intent) params.set("intent", intent);
  const status = parsePaymentStatus(link.status ?? "");
  if (status) params.set("status", status);
  return `/payments?${params.toString()}`;
}

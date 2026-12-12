import { formatMoney, normalizeMoneyAmount } from "@template/ui-core";
import {
  compactMoneyMetric,
  type AdminMetric,
} from "@/components/admin-patterns";

/*
 * Display helpers for backend analytics amounts: actual decimal currency
 * amounts in one reported currency (NGN 1,500.50 is `1500.50`). Averages and
 * normalized recurring revenue (a yearly price / 12) can carry more fraction
 * digits than the currency shows; they are rounded for display only and the
 * authoritative value is never rounded or rescaled. Amounts are never
 * converted or combined across currencies here. A known backend
 * `decimalPlaces` (currency directory) sets the display precision; `null`
 * means it is unknown and the amount is shown with its own digits.
 */

/** A wire decimal (an actual currency amount). */
export type AnalyticsAmount = number | string;

/**
 * A money KPI from an analytics amount: compact, with the exact amount kept
 * for assistive technology; unavailable when the value is not a decimal.
 */
export function analyticsAmountMetric(
  value: AnalyticsAmount,
  currencyCode: string,
  decimalPlaces?: number | null,
): AdminMetric {
  if (normalizeMoneyAmount(value) === undefined) {
    return { reason: "Not reported.", state: "unavailable" };
  }
  return compactMoneyMetric(value, currencyCode, decimalPlaces);
}

/** The exact display amount ("NGN 1,250.00") of an analytics amount. */
export function formatAnalyticsAmount(
  value: AnalyticsAmount,
  currencyCode: string,
  decimalPlaces?: number | null,
): string {
  return formatMoney(value, currencyCode, { decimalPlaces });
}

import { formatMinorUnits } from "@template/ui-core";
import {
  compactMoneyMetric,
  moneyMetric,
  type AdminMetric,
} from "@/components/admin-patterns";

/*
 * Display helpers for backend analytics amounts: decimal numbers of minor
 * currency units in one reported currency. Averages and normalized
 * recurring revenue (a yearly price / 12) can carry fractional minor units;
 * they are rounded half-up to a whole minor unit for display only. Amounts
 * are never converted or combined across currencies here. A known backend
 * `minorUnitExponent` (currency directory) sets the scale; `null` means it
 * is unknown and the raw minor units are shown rather than a guessed scale.
 */

/** A wire decimal (minor units). */
export type AnalyticsMinorAmount = number | string;

/** Half-up rounding to a whole minor unit, as a decimal string; `null` when unparseable. */
export function roundMinorUnits(value: AnalyticsMinorAmount): string | null {
  const text = String(value).trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const roundUp = fraction.length > 0 && Number(fraction[0]) >= 5;
  const integer = roundUp ? (BigInt(whole!) + 1n).toString() : whole!;
  return integer === "0" ? "0" : `${sign}${integer}`;
}

/**
 * A money KPI from a decimal minor-unit amount: compact for safe integers
 * (exact amount kept for assistive technology), otherwise exact.
 */
export function minorAmountMetric(
  value: AnalyticsMinorAmount,
  currencyCode: string,
  minorUnitExponent?: number | null,
): AdminMetric {
  const rounded = roundMinorUnits(value);
  if (rounded === null) {
    return { reason: "Not reported.", state: "unavailable" };
  }
  const amount = Number(rounded);
  return Number.isSafeInteger(amount)
    ? compactMoneyMetric(amount, currencyCode, minorUnitExponent)
    : moneyMetric(rounded, currencyCode, minorUnitExponent);
}

/** The exact display amount ("NGN 1,250.00") of a decimal minor-unit value. */
export function formatMinorAmount(
  value: AnalyticsMinorAmount,
  currencyCode: string,
  minorUnitExponent?: number | null,
): string {
  return formatMinorUnits(
    roundMinorUnits(value) ?? String(value),
    currencyCode,
    { minorUnitExponent },
  );
}

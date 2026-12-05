import { formatMinorUnits } from "@template/ui-core";

/*
 * Typed state for one admin figure (KPI tile, summary row source). A value
 * is either known and formatted, or explicitly loading, unavailable or in
 * error. "Unavailable" means there is no source for the figure; it is never
 * rendered as zero, a dash that could read as zero, or a sample number.
 */

export type AdminTrend = "up" | "down" | "neutral";

/** A change against a previous period; the label must state the direction. */
export type AdminMetricDelta = Readonly<{ label: string; trend: AdminTrend }>;

export type AdminMetric =
  | Readonly<{
      state: "ready";
      /** Already formatted for display, for example "12,480" or "₦18.4M". */
      value: string;
      /**
       * The exact figure when `value` is abbreviated ("NGN 6,200,000.00" for
       * "₦6.2M"): read by assistive technology and shown on hover.
       */
      exactValue?: string;
      delta?: AdminMetricDelta;
      /** Secondary context, for example "vs previous 30 days". */
      context?: string;
    }>
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "unavailable"; reason: string }>
  | Readonly<{ state: "error"; message: string }>;

const countFormatter = new Intl.NumberFormat("en-US");

/**
 * A count from a backend read. Missing or invalid input becomes
 * `unavailable`, so an absent figure never renders as "0".
 */
export function countMetric(
  value: number | null | undefined,
  unavailableReason = "Not available yet.",
): AdminMetric {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    return { reason: unavailableReason, state: "unavailable" };
  }
  return { state: "ready", value: countFormatter.format(value) };
}

/**
 * A money amount in minor units. Without a reported currency the amount
 * cannot be presented honestly, so the metric is unavailable.
 * `minorUnitExponent` is the backend's authoritative scale when known
 * (`null`: unknown, so the raw minor units are shown, never a guessed scale).
 */
export function moneyMetric(
  amountMinor: number | string | null | undefined,
  currencyCode: string | null | undefined,
  minorUnitExponent?: number | null,
): AdminMetric {
  if (amountMinor === null || amountMinor === undefined) {
    return { reason: "Not available yet.", state: "unavailable" };
  }
  if (!currencyCode?.trim()) {
    return { reason: "Currency not reported.", state: "unavailable" };
  }
  return {
    state: "ready",
    value: formatMinorUnits(amountMinor, currencyCode.trim().toUpperCase(), {
      minorUnitExponent,
    }),
  };
}

/**
 * A money KPI shown compactly ("₦6.2M", reference stat tiles) with the
 * exact amount kept as `exactValue`, so long amounts never wrap a tile.
 */
export function compactMoneyMetric(
  amountMinor: number | null | undefined,
  currencyCode: string | null | undefined,
  minorUnitExponent?: number | null,
): AdminMetric {
  const exact = moneyMetric(amountMinor, currencyCode, minorUnitExponent);
  if (
    exact.state !== "ready" ||
    typeof amountMinor !== "number" ||
    minorUnitExponent === null
  ) {
    return exact;
  }
  const currency = currencyCode!.trim().toUpperCase();
  const major = amountMinor / 10 ** minorExponent(currency, minorUnitExponent);
  // Below a million the symbol form is short enough to stay exact.
  const value =
    Math.abs(major) >= 1_000_000
      ? formatCompactMinorUnits(amountMinor, currency)
      : new Intl.NumberFormat("en-US", {
          currency,
          currencyDisplay: "narrowSymbol",
          // Whole amounts drop ".00" (reference "₦15,000").
          ...(Number.isInteger(major)
            ? { maximumFractionDigits: 0, minimumFractionDigits: 0 }
            : {}),
          style: "currency",
        }).format(major);
  return { exactValue: exact.value, state: "ready", value };
}

/** Adds supporting context to a ready metric; other states pass through. */
export function withMetricContext(
  metric: AdminMetric,
  context: string | undefined,
): AdminMetric {
  return metric.state === "ready" ? { ...metric, context } : metric;
}

function minorExponent(currency: string, known?: number | null): number {
  if (typeof known === "number" && Number.isInteger(known) && known >= 0) {
    return known;
  }
  return (
    new Intl.NumberFormat("en-GB", {
      currency,
      style: "currency",
    }).resolvedOptions().maximumFractionDigits ?? 2
  );
}

/**
 * Compact amount for chart axes ("₦790K", "₦1.2M") from minor units, using
 * the currency's own minor-unit exponent. Never combines currencies.
 */
export function formatCompactMinorUnits(
  amountMinor: number,
  currencyCode: string,
  minorUnitExponent?: number | null,
): string {
  const currency = currencyCode.trim().toUpperCase();
  if (minorUnitExponent === null) {
    // Unknown scale: the raw minor units, never a guessed conversion.
    return `${new Intl.NumberFormat("en-US", { notation: "compact" }).format(amountMinor)} ${currency} (minor)`;
  }
  const exponent = minorExponent(currency, minorUnitExponent);
  // en-US compact suffixes ("K", "M") are stable across ICU builds.
  return new Intl.NumberFormat("en-US", {
    currency,
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 1,
    // Explicit: older ICU keeps the currency's two-digit minimum ("790.0K").
    minimumFractionDigits: 0,
    notation: "compact",
    style: "currency",
  }).format(amountMinor / 10 ** exponent);
}

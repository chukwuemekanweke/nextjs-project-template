import {
  formatMoney,
  normalizeMoneyAmount,
  type MoneyAmount,
} from "@template/ui-core";

/*
 * Typed state for one admin figure (KPI tile, summary row source). A value
 * is either known and formatted, or explicitly loading, unavailable or in
 * error. "Unavailable" means there is no source for the figure; it is never
 * rendered as zero, a dash that could read as zero, or a sample number.
 */

export type AdminTrend = "up" | "down" | "neutral";

/** A change against a previous period; the label must state the direction. */
export type AdminMetricDelta = Readonly<{ label: string; trend: AdminTrend }>;

export type AdminMetricBreakdownValue = Readonly<{
  key: string;
  value: string;
  exactValue?: string;
}>;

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
      /** Separate, non-additive figures such as one monetary value per currency. */
      values?: readonly AdminMetricBreakdownValue[];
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
 * An actual currency amount (NGN 1,500.50 is `1500.50`), formatted without
 * rescaling. Without a reported currency the amount cannot be presented
 * honestly, so the metric is unavailable. `decimalPlaces` is the backend's
 * authoritative display precision when known (`null`: unknown, so the
 * amount is shown with its own digits, never a guessed precision).
 */
export function moneyMetric(
  amount: MoneyAmount | null | undefined,
  currencyCode: string | null | undefined,
  decimalPlaces?: number | null,
): AdminMetric {
  if (amount === null || amount === undefined) {
    return { reason: "Not available yet.", state: "unavailable" };
  }
  if (!currencyCode?.trim()) {
    return { reason: "Currency not reported.", state: "unavailable" };
  }
  return {
    state: "ready",
    value: formatMoney(amount, currencyCode.trim().toUpperCase(), {
      decimalPlaces,
    }),
  };
}

/**
 * A money KPI shown compactly ("₦6.2M", reference stat tiles) with the
 * exact amount kept as `exactValue`, so long amounts never wrap a tile.
 * The compact form is display-only rounding of the actual amount.
 */
export function compactMoneyMetric(
  amount: MoneyAmount | null | undefined,
  currencyCode: string | null | undefined,
  decimalPlaces?: number | null,
): AdminMetric {
  const exact = moneyMetric(amount, currencyCode, decimalPlaces);
  const normalized =
    amount === null || amount === undefined
      ? undefined
      : normalizeMoneyAmount(amount);
  if (
    exact.state !== "ready" ||
    normalized === undefined ||
    decimalPlaces === null
  ) {
    return exact;
  }
  const currency = currencyCode!.trim().toUpperCase();
  const value = Number(normalized);
  let display: string;
  try {
    // Below a million the symbol form is short enough to stay exact.
    display =
      Math.abs(value) >= 1_000_000
        ? formatCompactMoney(value, currency)
        : formatSymbolMoney(normalized, currency, decimalPlaces);
  } catch {
    return exact;
  }
  return { exactValue: exact.value, state: "ready", value: display };
}

/** Adds supporting context to a ready metric; other states pass through. */
export function withMetricContext(
  metric: AdminMetric,
  context: string | undefined,
): AdminMetric {
  return metric.state === "ready" ? { ...metric, context } : metric;
}

function formatSymbolMoney(
  normalized: string,
  currency: string,
  decimalPlaces: number | undefined,
): string {
  const whole = !normalized.includes(".");
  const format = new Intl.NumberFormat("en-US", {
    currency,
    currencyDisplay: "narrowSymbol",
    // Whole amounts drop ".00" (reference "₦15,000").
    ...(whole
      ? { maximumFractionDigits: 0, minimumFractionDigits: 0 }
      : decimalPlaces === undefined
        ? {}
        : {
            maximumFractionDigits: decimalPlaces,
            minimumFractionDigits: decimalPlaces,
          }),
    style: "currency",
  }).format as unknown as (value: string) => string;
  return format(normalized);
}

/**
 * Compact amount for chart axes and tiles ("₦790K", "₦1.2M") from an actual
 * currency amount. Display rounding only; never combines currencies.
 */
export function formatCompactMoney(
  amount: number,
  currencyCode: string,
): string {
  const currency = currencyCode.trim().toUpperCase();
  try {
    // en-US compact suffixes ("K", "M") are stable across ICU builds.
    return new Intl.NumberFormat("en-US", {
      currency,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits: 1,
      // Explicit: older ICU keeps the currency's two-digit minimum ("790.0K").
      minimumFractionDigits: 0,
      notation: "compact",
      style: "currency",
    }).format(amount);
  } catch {
    return `${new Intl.NumberFormat("en-US", { notation: "compact" }).format(amount)} ${currency}`;
  }
}

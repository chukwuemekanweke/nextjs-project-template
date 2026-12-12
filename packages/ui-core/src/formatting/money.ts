/**
 * Presentation-only formatting for authoritative monetary amounts.
 *
 * Every first-party backend amount is an actual decimal currency amount
 * (NGN 1,500.50 is `1500.50`, never `150050`), so amounts are formatted as
 * given and never rescaled. Decimal strings are formatted exactly (no binary
 * floating point); the currency's precision only decides how many fraction
 * digits are shown.
 */

const DEFAULT_LOCALE = "en-US";
const DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d+))?$/;
const MAX_FRACTION_DIGITS = 20;

/** An actual currency amount as the backend serializes `decimal`. */
export type MoneyAmount = number | string;

export type MoneyFormatOptions = Readonly<{
  locale?: string;
  /**
   * The backend's authoritative decimal places for the currency (currency
   * directory `decimalPlaces`). Omitted, `Intl`'s precision for the currency
   * is used. `null` means the precision is unknown, so the amount is shown
   * with exactly the fraction digits it carries instead of a guessed
   * precision.
   */
  decimalPlaces?: number | null;
}>;

function validDecimalPlaces(value: number | null | undefined) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_FRACTION_DIGITS
    ? value
    : undefined;
}

/**
 * The canonical decimal string of an amount ("1500.50" → "1500.5",
 * 1500.5 → "1500.5", "-0.0" → "0"), or `undefined` when the value is not a
 * plain finite decimal. Numbers in exponent notation are rejected rather
 * than expanded.
 */
export function normalizeMoneyAmount(value: MoneyAmount): string | undefined {
  if (typeof value === "number" && !Number.isFinite(value)) {
    return undefined;
  }
  const text = (typeof value === "number" ? String(value) : value).trim();
  const match = DECIMAL_PATTERN.exec(text);
  if (!match) {
    return undefined;
  }
  const [, sign, rawWhole = "0", rawFraction = ""] = match;
  const whole = rawWhole.replace(/^0+(?=\d)/, "");
  const fraction = rawFraction.replace(/0+$/, "");
  const zero = whole === "0" && fraction === "";
  return `${zero ? "" : sign}${whole}${fraction ? `.${fraction}` : ""}`;
}

/** The number of fraction digits a canonical amount carries. */
function fractionDigitsOf(normalized: string): number {
  const point = normalized.indexOf(".");
  return point < 0 ? 0 : normalized.length - point - 1;
}

/**
 * The number of decimal places `Intl` uses to present a currency (NGN 2,
 * XOF 0, KWD 3), if the code is a currency `Intl` accepts.
 */
export function currencyDisplayDecimalPlaces(
  currencyCode: string,
  locale: string = DEFAULT_LOCALE,
): number | undefined {
  try {
    return new Intl.NumberFormat(locale, {
      currency: currencyCode,
      style: "currency",
    }).resolvedOptions().maximumFractionDigits;
  } catch {
    return undefined;
  }
}

/**
 * Formats an actual currency amount for display: `formatMoney(1500.5,
 * "NGN")` is "NGN 1,500.50", `formatMoney("25.99", "USD")` is "$25.99" and
 * `formatMoney(1500, "XOF")` is "F CFA 1,500". An amount with more fraction
 * digits than the currency shows (a normalized analytics average) is
 * rounded for display only. Returns a neutral "<amount> <code>"
 * representation rather than throwing when the currency or amount cannot be
 * interpreted.
 */
export function formatMoney(
  amount: MoneyAmount,
  currencyCode: string,
  { locale = DEFAULT_LOCALE, decimalPlaces }: MoneyFormatOptions = {},
): string {
  const fallback = `${String(amount).trim()} ${currencyCode}`;
  const normalized = normalizeMoneyAmount(amount);
  if (normalized === undefined) {
    return fallback;
  }
  const known = validDecimalPlaces(decimalPlaces);
  let digits: Intl.NumberFormatOptions;
  if (decimalPlaces === null) {
    // Unknown precision: show exactly the digits the amount carries.
    const own = Math.min(fractionDigitsOf(normalized), MAX_FRACTION_DIGITS);
    digits = { maximumFractionDigits: own, minimumFractionDigits: own };
  } else if (known !== undefined) {
    digits = { maximumFractionDigits: known, minimumFractionDigits: known };
  } else {
    digits = {};
  }
  let formatter: Intl.NumberFormat;
  try {
    formatter = new Intl.NumberFormat(locale, {
      currency: currencyCode,
      style: "currency",
      ...digits,
    });
  } catch {
    return fallback;
  }
  // Intl.NumberFormat formats decimal strings exactly (ES2023); the cast only
  // widens the ES2022 type declaration this workspace compiles against.
  const format = formatter.format as unknown as (value: string) => string;
  return format(normalized);
}

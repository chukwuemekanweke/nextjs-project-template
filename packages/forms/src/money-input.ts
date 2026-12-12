/*
 * Strict parsing of typed monetary amounts into actual decimal currency
 * amounts ("1,500.50" → "1500.50" → JSON `1500.5`).
 *
 * Every first-party backend amount is an actual currency amount, so nothing
 * here converts to or from minor units. The currency's decimal places only
 * limit how many fraction digits an amount may carry.
 *
 * Domain-neutral: callers own business rules (minimums, maximums, whether
 * zero is allowed) and all user-facing copy. Parsing never uses binary
 * floating point and never rounds: an amount with more decimal places than
 * the currency allows is rejected, not adjusted.
 *
 * Supported input format: ASCII digits, an optional "." decimal separator,
 * and optional "," thousands separators in groups of exactly three
 * ("1,234,567.89"). Surrounding whitespace is ignored; embedded whitespace,
 * signs, currency symbols and other separators are rejected. Formatting for
 * display stays in `formatMoney` (`@template/ui-core`).
 */
import { normalizeMoneyAmount, type MoneyAmount } from "@template/ui-core";

export type MoneyInputErrorReason =
  /** Nothing was entered. */
  | "empty"
  /** Not a decimal amount in the supported format. */
  | "invalidFormat"
  /** Thousands separators are not in groups of three ("1,2", "5,0,0,0"). */
  | "grouping"
  /** A leading minus sign. */
  | "negative"
  /** More decimal places than the currency allows. */
  | "precision"
  /** The currency's decimal precision cannot be established. */
  | "unsupportedCurrency"
  /**
   * Larger than the caller's maximum, or too many significant digits to be
   * sent as an exact JSON number.
   */
  | "tooLarge";

export type MoneyInputResult =
  | Readonly<{
      ok: true;
      /** The exact amount as typed, ungrouped: "1,500.50" → "1500.50". */
      amount: string;
      /**
       * The same amount as a JSON-safe number (`1500.5`); serializing it
       * yields exactly `amount`'s value.
       */
      value: number;
      decimalPlaces: number;
    }>
  | Readonly<{
      ok: false;
      reason: MoneyInputErrorReason;
      /** Known when the currency resolved; useful for precision copy. */
      decimalPlaces?: number;
    }>;

export type MoneyInputOptions = Readonly<{
  /** Inclusive upper limit, as an actual currency amount. */
  maximumAmount?: MoneyAmount;
  /**
   * Precision supplied by an authoritative source (the backend currency
   * directory's `decimalPlaces`). Omitted, it is resolved from `Intl` for
   * known ISO 4217 codes. `null` means the backend has no authoritative
   * precision, so the currency is unsupported: it is never guessed.
   */
  decimalPlaces?: number | null;
}>;

const PLAIN_AMOUNT = /^\d+(?:\.\d+)?$/;
const GROUPED_AMOUNT = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;
const CURRENCY_CODE = /^[A-Z]{3}$/;
/** ISO 4217 defines no currency with more than four decimal places. */
const MAX_DECIMAL_PLACES = 4;

let supportedCurrencies: ReadonlySet<string> | undefined;

function isSupportedCurrency(currencyCode: string): boolean {
  if (!supportedCurrencies) {
    supportedCurrencies = new Set(Intl.supportedValuesOf("currency"));
  }
  return supportedCurrencies.has(currencyCode);
}

/**
 * The decimal places of an ISO 4217 currency `Intl` knows (XOF 0, NGN 2,
 * KWD 3), or `undefined`. Unlike a formatter lookup it does not assume two
 * digits for a well-formed but unknown code such as "XYZ". Prefer the
 * backend's `decimalPlaces` for monetary writes.
 */
export function resolveCurrencyDecimalPlaces(
  currencyCode: string,
): number | undefined {
  if (!CURRENCY_CODE.test(currencyCode) || !isSupportedCurrency(currencyCode)) {
    return undefined;
  }
  try {
    return new Intl.NumberFormat("en-US", {
      currency: currencyCode,
      style: "currency",
    }).resolvedOptions().maximumFractionDigits;
  } catch {
    return undefined;
  }
}

function resolveDecimalPlaces(
  currencyCode: string,
  supplied: number | null | undefined,
): number | undefined {
  if (supplied === null) {
    return undefined;
  }
  if (supplied === undefined) {
    return resolveCurrencyDecimalPlaces(currencyCode);
  }
  return Number.isInteger(supplied) &&
    supplied >= 0 &&
    supplied <= MAX_DECIMAL_PLACES
    ? supplied
    : undefined;
}

/**
 * The amount as a JSON number that serializes back to exactly the same
 * decimal value, or `undefined` when a binary double cannot carry it (too
 * many significant digits). Use it for request bodies whose backend field is
 * a JSON number.
 */
export function moneyAmountToJsonNumber(
  amount: MoneyAmount,
): number | undefined {
  const normalized = normalizeMoneyAmount(amount);
  if (normalized === undefined) {
    return undefined;
  }
  const value = Number(normalized);
  return Number.isFinite(value) && normalizeMoneyAmount(value) === normalized
    ? value
    : undefined;
}

/**
 * Parses a typed amount ("12,500.50") into an exact actual currency amount.
 * Zero is returned as a valid amount; whether it is acceptable is the
 * caller's rule.
 */
export function parseMoneyInput(
  text: string,
  currencyCode: string,
  { maximumAmount, decimalPlaces }: MoneyInputOptions = {},
): MoneyInputResult {
  const places = resolveDecimalPlaces(currencyCode, decimalPlaces);
  if (places === undefined) {
    return { ok: false, reason: "unsupportedCurrency" };
  }
  const fail = (reason: MoneyInputErrorReason): MoneyInputResult => ({
    decimalPlaces: places,
    ok: false,
    reason,
  });

  const input = text.trim();
  if (input === "") {
    return fail("empty");
  }
  if (input.startsWith("-")) {
    return fail("negative");
  }

  let ungrouped: string;
  if (PLAIN_AMOUNT.test(input)) {
    ungrouped = input;
  } else if (GROUPED_AMOUNT.test(input)) {
    ungrouped = input.replaceAll(",", "");
  } else if (/^[\d,]+(?:\.\d+)?$/.test(input)) {
    return fail("grouping");
  } else {
    return fail("invalidFormat");
  }

  const [whole = "0", fraction = ""] = ungrouped.split(".");
  if (fraction.length > places) {
    return fail("precision");
  }
  const amount = `${whole.replace(/^0+(?=\d)/, "")}${fraction ? `.${fraction}` : ""}`;

  if (
    maximumAmount !== undefined &&
    (compareMoneyAmounts(amount, maximumAmount) ?? 1) > 0
  ) {
    return fail("tooLarge");
  }
  const value = moneyAmountToJsonNumber(amount);
  if (value === undefined) {
    return fail("tooLarge");
  }
  return { amount, decimalPlaces: places, ok: true, value };
}

/**
 * Editable text for an authoritative actual amount (1500.5 in a 2-place
 * currency → "1500.50"; with `omitZeroFraction`, 5000 → "5000"). Returns
 * `undefined` when the amount is negative or malformed, the currency
 * precision is unknown, or the amount carries more significant fraction
 * digits than the currency allows (it could not be saved unchanged).
 */
export function moneyAmountToInput(
  amount: MoneyAmount,
  currencyCode: string,
  {
    decimalPlaces,
    omitZeroFraction = false,
  }: Readonly<{
    decimalPlaces?: number | null;
    omitZeroFraction?: boolean;
  }> = {},
): string | undefined {
  const places = resolveDecimalPlaces(currencyCode, decimalPlaces);
  const normalized = normalizeMoneyAmount(amount);
  if (
    places === undefined ||
    normalized === undefined ||
    normalized.startsWith("-")
  ) {
    return undefined;
  }
  const [whole = "0", fraction = ""] = normalized.split(".");
  if (fraction.length > places) {
    return undefined;
  }
  if (places === 0 || (omitZeroFraction && fraction === "")) {
    return whole;
  }
  return `${whole}.${fraction.padEnd(places, "0")}`;
}

/**
 * Compares two actual amounts exactly (-1, 0 or 1) without binary floating
 * point; `undefined` when either is not a plain decimal.
 */
export function compareMoneyAmounts(
  left: MoneyAmount,
  right: MoneyAmount,
): -1 | 0 | 1 | undefined {
  const a = normalizeMoneyAmount(left);
  const b = normalizeMoneyAmount(right);
  if (a === undefined || b === undefined) {
    return undefined;
  }
  const scale = (value: string, digits: number) => {
    const [whole = "0", fraction = ""] = value.split(".");
    return BigInt(`${whole}${fraction.padEnd(digits, "0")}`);
  };
  const digits = Math.max(
    a.split(".")[1]?.length ?? 0,
    b.split(".")[1]?.length ?? 0,
  );
  const x = scale(a, digits);
  const y = scale(b, digits);
  return x === y ? 0 : x < y ? -1 : 1;
}

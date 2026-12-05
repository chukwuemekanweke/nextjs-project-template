/**
 * Presentation-only formatting for authoritative amounts expressed in whole
 * minor currency units (for example kobo or cents). Conversion uses decimal
 * string arithmetic, never binary floating point, and the currency's own
 * minor-unit scale from `Intl` (JPY 0, NGN 2, KWD 3, ...).
 */

const DEFAULT_LOCALE = "en-US";
const INTEGER_PATTERN = /^-?\d+$/;

export type MoneyFormatOptions = Readonly<{
  locale?: string;
  /**
   * The backend's authoritative minor-unit exponent for the currency (for
   * example from the currency directory). Omitted, `Intl`'s scale is used;
   * `null` means the exponent is unknown, so the raw minor-unit amount is
   * shown with its code instead of guessing a scale.
   */
  minorUnitExponent?: number | null;
}>;

function currencyFormatter(
  currencyCode: string,
  locale: string,
  digits?: number,
) {
  return new Intl.NumberFormat(locale, {
    currency: currencyCode,
    style: "currency",
    ...(digits === undefined
      ? {}
      : { maximumFractionDigits: digits, minimumFractionDigits: digits }),
  });
}

function validExponent(value: number | null | undefined) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 20
    ? value
    : undefined;
}

/** The number of minor-unit digits `Intl` uses for a currency, if known. */
export function currencyMinorUnitDigits(
  currencyCode: string,
  locale: string = DEFAULT_LOCALE,
): number | undefined {
  try {
    return currencyFormatter(currencyCode, locale).resolvedOptions()
      .maximumFractionDigits;
  } catch {
    return undefined;
  }
}

/** Converts an integer minor-unit amount to an exact decimal string. */
export function minorUnitsToDecimalString(
  minorUnits: number | string | bigint,
  digits: number,
): string | undefined {
  const raw =
    typeof minorUnits === "number"
      ? Number.isSafeInteger(minorUnits)
        ? minorUnits.toString()
        : undefined
      : minorUnits.toString().trim();
  if (!raw || !INTEGER_PATTERN.test(raw)) {
    return undefined;
  }
  const negative = raw.startsWith("-");
  const digitsOnly = (negative ? raw.slice(1) : raw).replace(/^0+(?=\d)/, "");
  if (digits === 0) {
    return `${negative ? "-" : ""}${digitsOnly}`;
  }
  const padded = digitsOnly.padStart(digits + 1, "0");
  const whole = padded.slice(0, -digits);
  const fraction = padded.slice(-digits);
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

/**
 * Formats whole minor units for display. Returns a neutral representation
 * rather than throwing when the currency or amount cannot be interpreted.
 */
export function formatMinorUnits(
  minorUnits: number | string | bigint,
  currencyCode: string,
  { locale = DEFAULT_LOCALE, minorUnitExponent }: MoneyFormatOptions = {},
): string {
  const explicit = validExponent(minorUnitExponent);
  const digits =
    minorUnitExponent === undefined
      ? currencyMinorUnitDigits(currencyCode, locale)
      : explicit;
  const decimal =
    digits === undefined
      ? undefined
      : minorUnitsToDecimalString(minorUnits, digits);
  if (digits === undefined || decimal === undefined) {
    return `${String(minorUnits)} ${currencyCode} (minor units)`;
  }
  let formatter: Intl.NumberFormat;
  try {
    formatter = currencyFormatter(currencyCode, locale, explicit);
  } catch {
    return `${String(minorUnits)} ${currencyCode} (minor units)`;
  }
  // Intl.NumberFormat formats decimal strings exactly (ES2023); the cast only
  // widens the ES2022 type declaration this workspace compiles against.
  const format = formatter.format as unknown as (value: string) => string;
  return format(decimal);
}

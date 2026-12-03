import type {
  ReferenceDataCategory,
  ReferenceDataRow,
} from "./reference-data-model";

/*
 * SAMPLE DATA for the published reference-data demo (`/reference-data`).
 * Codes follow ISO 3166-1, ISO 639-1 and ISO 4217 so the presentation is
 * realistic, but the list and statuses are a sample, not the backend's
 * reference catalogue. Ids start with `demo-`.
 */

type Country = readonly [
  code: string,
  name: string,
  currency: string,
  dial: string,
];

const countries: readonly Country[] = [
  ["NG", "Nigeria", "NGN", "+234"],
  ["GH", "Ghana", "GHS", "+233"],
  ["KE", "Kenya", "KES", "+254"],
  ["ZA", "South Africa", "ZAR", "+27"],
  ["EG", "Egypt", "EGP", "+20"],
  ["MA", "Morocco", "MAD", "+212"],
  ["SN", "Senegal", "XOF", "+221"],
  ["CI", "Côte d’Ivoire", "XOF", "+225"],
  ["CM", "Cameroon", "XAF", "+237"],
  ["RW", "Rwanda", "RWF", "+250"],
  ["UG", "Uganda", "UGX", "+256"],
  ["TZ", "Tanzania", "TZS", "+255"],
  ["ET", "Ethiopia", "ETB", "+251"],
  ["GB", "United Kingdom", "GBP", "+44"],
  ["IE", "Ireland", "EUR", "+353"],
  ["FR", "France", "EUR", "+33"],
  ["DE", "Germany", "EUR", "+49"],
  ["NL", "Netherlands", "EUR", "+31"],
  ["ES", "Spain", "EUR", "+34"],
  ["US", "United States", "USD", "+1"],
  ["CA", "Canada", "CAD", "+1"],
  ["BR", "Brazil", "BRL", "+55"],
  ["IN", "India", "INR", "+91"],
  ["AE", "United Arab Emirates", "AED", "+971"],
];

const languages: readonly (readonly [string, string])[] = [
  ["en", "English"],
  ["fr", "French"],
  ["ar", "Arabic"],
  ["pt", "Portuguese"],
  ["es", "Spanish"],
  ["de", "German"],
  ["sw", "Swahili"],
  ["yo", "Yoruba"],
  ["ig", "Igbo"],
  ["ha", "Hausa"],
  ["am", "Amharic"],
  ["zu", "Zulu"],
];

const currencies: readonly (readonly [string, string])[] = [
  ["NGN", "Nigerian naira"],
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "Pound sterling"],
  ["GHS", "Ghanaian cedi"],
  ["KES", "Kenyan shilling"],
  ["ZAR", "South African rand"],
  ["XOF", "West African CFA franc"],
  ["XAF", "Central African CFA franc"],
  ["EGP", "Egyptian pound"],
  ["CAD", "Canadian dollar"],
  ["AED", "UAE dirham"],
];

/** Sample "Inactive" entries so the status column shows variation. */
const inactive = new Set(["ET", "BR", "am", "zu", "XAF", "AED"]);
const status = (code: string) => (inactive.has(code) ? "Inactive" : "Active");

export const referenceDataDemoRows: Readonly<
  Record<ReferenceDataCategory, readonly ReferenceDataRow[]>
> = {
  countries: countries.map(([code, name, currency, dialCode]) => ({
    code,
    currency,
    dialCode,
    id: `demo-country-${code.toLowerCase()}`,
    name,
    status: status(code),
  })),
  currencies: currencies.map(([code, name]) => ({
    code,
    id: `demo-currency-${code.toLowerCase()}`,
    name,
    status: status(code),
  })),
  languages: languages.map(([code, name]) => ({
    code,
    id: `demo-language-${code}`,
    name,
    status: status(code),
  })),
};

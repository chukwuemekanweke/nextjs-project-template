/** Wire contracts owned by the reference-data domain. */
export type CountryResponse = {
  callingCode: string | null;
  countryId: string;
  flagUrl: string;
  name: string;
  shortCode: string;
};

export type GetCountriesQueryResponse = Array<CountryResponse>;

export type LanguageResponse = {
  code: string;
  name: string;
  nativeName: string;
};

export type GetLanguagesQueryResponse = Array<LanguageResponse>;

/**
 * A currency the platform recognizes (backend `CurrenciesController`, any
 * signed-in user with an active session). Deactivated currencies stay
 * listed so historical figures remain resolvable; `isActive` is the
 * catalog flag, not proof that payments are possible.
 */
export type CurrencyResponse = {
  /** The id report and payment filters accept as `currencyId`. */
  currencyId: string;
  /** Upper-case ISO 4217 code. */
  currencyCode: string;
  name: string;
  /**
   * Authoritative decimal places an amount in this currency may carry (2 for
   * NGN, 0 for XOF). It describes precision only: every amount the API
   * exchanges is already an actual currency amount (NGN 1,500.50 is
   * `1500.50`). `null` when the platform has no authoritative precision;
   * never guess one, and reject monetary writes in that currency.
   */
  decimalPlaces: number | null;
  isActive: boolean;
};

/** Ordered by `currencyCode`, then `currencyId`. */
export type GetCurrenciesQueryResponse = Array<CurrencyResponse>;

export const referenceDataOperations = {
  getCountries: { method: "GET", path: "/api/v1/reference-data/countries" },
  getLanguages: { method: "GET", path: "/api/v1/reference-data/languages" },
  getCurrencies: { method: "GET", path: "/api/v1/reference-data/currencies" },
} as const;

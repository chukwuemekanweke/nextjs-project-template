/** Wire contracts owned by the reference-data domain. */
export type CountryResponse = {
  callingCode: string | null;
  countryId: string;
  flagUrl: string;
  name: string;
  shortCode: string;
};

export type GetCountriesQueryResponse = Array<CountryResponse>;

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
   * Authoritative ISO 4217 minor-unit exponent (2 for NGN, 0 for XOF);
   * `null` when unknown, in which case a scale must never be guessed.
   */
  minorUnitExponent: number | null;
  isActive: boolean;
};

/** Ordered by `currencyCode`, then `currencyId`. */
export type GetCurrenciesQueryResponse = Array<CurrencyResponse>;

export const referenceDataOperations = {
  getCountries: { method: "GET", path: "/api/v1/reference-data/countries" },
  getCurrencies: { method: "GET", path: "/api/v1/reference-data/currencies" },
} as const;

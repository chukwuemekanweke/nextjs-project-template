import type {
  CountryResponse,
  CurrencyResponse,
  LanguageResponse,
} from "@template/api-client/reference-data";
import type { ReferenceDataRow } from "./reference-data-model";

export function mapCountry(country: CountryResponse): ReferenceDataRow {
  return {
    code: country.shortCode,
    dialCode: country.callingCode,
    flagUrl: country.flagUrl.trim() || null,
    id: country.countryId,
    name: country.name,
  };
}

export function mapLanguage(language: LanguageResponse): ReferenceDataRow {
  return {
    code: language.code,
    id: language.code,
    name: language.name,
    nativeName: language.nativeName,
  };
}

export function mapCurrency(currency: CurrencyResponse): ReferenceDataRow {
  return {
    code: currency.currencyCode,
    decimalPlaces: currency.decimalPlaces,
    id: currency.currencyId,
    name: currency.name,
    status: currency.isActive ? "Active" : "Inactive",
  };
}

import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  GetCountriesQueryResponse,
  GetCurrenciesQueryResponse,
  GetLanguagesQueryResponse,
} from "./contracts";
import { getCountries, getCurrencies, getLanguages } from "./operations";

export interface ReferenceDataClient {
  getCountries(
    options?: ApiOperationOptions,
  ): Promise<GetCountriesQueryResponse>;
  getCurrencies(
    options?: ApiOperationOptions,
  ): Promise<GetCurrenciesQueryResponse>;
  getLanguages(
    options?: ApiOperationOptions,
  ): Promise<GetLanguagesQueryResponse>;
}

export function createReferenceDataClient(
  transport: ApiTransport,
): ReferenceDataClient {
  return {
    getCountries: (options) => getCountries(transport, options),
    getCurrencies: (options) => getCurrencies(transport, options),
    getLanguages: (options) => getLanguages(transport, options),
  };
}

import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  GetCountriesQueryResponse,
  GetCurrenciesQueryResponse,
} from "./contracts";
import { getCountries, getCurrencies } from "./operations";

export interface ReferenceDataClient {
  getCountries(
    options?: ApiOperationOptions,
  ): Promise<GetCountriesQueryResponse>;
  getCurrencies(
    options?: ApiOperationOptions,
  ): Promise<GetCurrenciesQueryResponse>;
}

export function createReferenceDataClient(
  transport: ApiTransport,
): ReferenceDataClient {
  return {
    getCountries: (options) => getCountries(transport, options),
    getCurrencies: (options) => getCurrencies(transport, options),
  };
}

import type {
  GetCountriesQueryResponse,
  GetCurrenciesQueryResponse,
  GetLanguagesQueryResponse,
} from "./contracts";
import { referenceDataOperations } from "./contracts";
import type { ApiOperationOptions, ApiTransport } from "../client";

export const getCountries = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<GetCountriesQueryResponse>({
    ...referenceDataOperations.getCountries,
    ...options,
  });

export const getCurrencies = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<GetCurrenciesQueryResponse>({
    ...referenceDataOperations.getCurrencies,
    ...options,
  });

export const getLanguages = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<GetLanguagesQueryResponse>({
    ...referenceDataOperations.getLanguages,
    ...options,
  });

import type { ReferenceDataClient } from "@template/api-client/reference-data";
import { referenceDataOperations } from "@template/api-client/reference-data";
import { getQueryOptions } from "../query-client/get-query-options";
import { referenceDataKeys } from "./reference-data.keys";

export const countriesQueryOptions = (client: ReferenceDataClient) =>
  getQueryOptions(referenceDataOperations.getCountries, {
    queryKey: referenceDataKeys.countries(),
    queryFn: ({ signal }) => client.getCountries({ signal }),
    staleTime: 24 * 60 * 60 * 1_000,
  });

/** Supported application languages are a small, relatively static catalogue. */
export const languagesQueryOptions = (client: ReferenceDataClient) =>
  getQueryOptions(referenceDataOperations.getLanguages, {
    queryKey: referenceDataKeys.languages(),
    queryFn: ({ signal }) => client.getLanguages({ signal }),
    staleTime: 24 * 60 * 60 * 1_000,
  });

/**
 * The recognized-currency directory. The backend reads it uncached so a
 * deactivation shows at once; a short stale time keeps that true here.
 */
export const currenciesQueryOptions = (client: ReferenceDataClient) =>
  getQueryOptions(referenceDataOperations.getCurrencies, {
    queryKey: referenceDataKeys.currencies(),
    queryFn: ({ signal }) => client.getCurrencies({ signal }),
    staleTime: 5 * 60 * 1_000,
  });

"use client";

import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  countriesQueryOptions,
  currenciesQueryOptions,
  languagesQueryOptions,
} from "./reference-data.queries";

export const useCountries = () =>
  useQuery(countriesQueryOptions(useApiClient().referenceData));

/** Requires a signed-in session: call through an authenticated BFF route. */
export const useCurrencies = () =>
  useQuery(currenciesQueryOptions(useApiClient().referenceData));

/** Requires a signed-in session in the Admin Portal BFF. */
export const useLanguages = () =>
  useQuery(languagesQueryOptions(useApiClient().referenceData));

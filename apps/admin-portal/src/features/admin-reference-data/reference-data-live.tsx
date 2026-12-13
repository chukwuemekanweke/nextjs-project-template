"use client";

import { isApiError } from "@template/api-client";
import type {
  CountryResponse,
  CurrencyResponse,
  LanguageResponse,
} from "@template/api-client/reference-data";
import {
  useCountries,
  useCurrencies,
  useLanguages,
} from "@template/api-react/reference-data";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import {
  forbiddenRequestDetails,
  readErrorMessage,
} from "@/components/admin-patterns";
import { mapCountry, mapCurrency, mapLanguage } from "./reference-data-mappers";
import {
  REFERENCE_DATA_CATEGORIES,
  type ReferenceDataCategory,
  type ReferenceDataModel,
  type ReferenceDataRow,
} from "./reference-data-model";
import { ReferenceDataScreen } from "./reference-data-screen";

const PAGE_SIZE = 20;

export function parseReferenceDataCategory(
  value: string | null,
): ReferenceDataCategory {
  return (
    REFERENCE_DATA_CATEGORIES.find((category) => category === value) ??
    "countries"
  );
}

export function parseReferenceDataPage(value: string | null): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

function includesQuery(row: ReferenceDataRow, query: string) {
  const needle = query.trim().toLocaleLowerCase();
  return (
    !needle ||
    [
      row.code,
      row.name,
      row.nativeName,
      row.dialCode,
      row.status,
      row.decimalPlaces,
    ].some((value) =>
      value === null || value === undefined
        ? false
        : String(value).toLocaleLowerCase().includes(needle),
    )
  );
}

export function cataloguePage(
  rows: readonly ReferenceDataRow[],
  query: string,
  requestedPage: number,
): ReferenceDataModel {
  const filtered = rows.filter((row) => includesQuery(row, query));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  return {
    page,
    pageSize: PAGE_SIZE,
    rows: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    state: "ready",
    totalItems: filtered.length,
    totalPages,
  };
}

type CatalogueQuery<T> = Readonly<{
  data?: readonly T[];
  error: unknown;
  isPending: boolean;
  refetch: () => unknown;
}>;

export function catalogueState<T>(
  query: CatalogueQuery<T>,
  map: (value: T) => ReferenceDataRow,
  search: string,
  page: number,
): ReferenceDataModel {
  if (query.isPending) return { state: "loading" };
  if (!query.data) {
    return isApiError(query.error) && query.error.kind === "forbidden"
      ? {
          requestDetails: forbiddenRequestDetails(query.error),
          state: "forbidden",
        }
      : {
          message: readErrorMessage(
            query.error,
            "Reference data could not be loaded.",
          ),
          state: "error",
        };
  }
  return cataloguePage(query.data.map(map), search, page);
}

type CatalogueProps = Readonly<{
  category: ReferenceDataCategory;
  onCategoryChange: (category: ReferenceDataCategory) => void;
  onFiltersChange: (query: string) => void;
  onInvalidPage: (page: number) => void;
  onPageChange: (page: number) => void;
  page: number;
  query: string;
}>;

function CatalogueView<T>({
  category,
  map,
  onCategoryChange,
  onFiltersChange,
  onInvalidPage,
  onPageChange,
  page,
  query,
  read,
}: CatalogueProps &
  Readonly<{
    map: (value: T) => ReferenceDataRow;
    read: CatalogueQuery<T>;
  }>) {
  const model = catalogueState(read, map, query, page);
  const resolvedPage =
    model.state === "ready" && "page" in model ? model.page : page;
  useEffect(() => {
    if (resolvedPage !== page) onInvalidPage(resolvedPage);
  }, [onInvalidPage, page, resolvedPage]);
  return (
    <ReferenceDataScreen
      category={category}
      filters={{ query }}
      model={model}
      onCategoryChange={onCategoryChange}
      onFiltersChange={(filters) => onFiltersChange(filters.query)}
      onPageChange={onPageChange}
      onRetry={() => void read.refetch()}
    />
  );
}

function CountriesCatalogue(props: CatalogueProps) {
  return (
    <CatalogueView<CountryResponse>
      {...props}
      map={mapCountry}
      read={useCountries()}
    />
  );
}

function LanguagesCatalogue(props: CatalogueProps) {
  return (
    <CatalogueView<LanguageResponse>
      {...props}
      map={mapLanguage}
      read={useLanguages()}
    />
  );
}

function CurrenciesCatalogue(props: CatalogueProps) {
  return (
    <CatalogueView<CurrencyResponse>
      {...props}
      map={mapCurrency}
      read={useCurrencies()}
    />
  );
}

export function ReferenceDataLive() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const category = parseReferenceDataCategory(params.get("tab"));
  const query = (params.get("q") ?? "").slice(0, 100);
  const page = parseReferenceDataPage(params.get("page"));

  function navigate(next: {
    category: ReferenceDataCategory;
    query: string;
    page?: number;
  }) {
    const search = new URLSearchParams();
    if (next.category !== "countries") search.set("tab", next.category);
    if (next.query.trim()) search.set("q", next.query);
    if (next.page && next.page > 1) search.set("page", String(next.page));
    const value = search.toString();
    router.replace(value ? `${pathname}?${value}` : pathname, {
      scroll: false,
    });
  }

  const catalogueProps = {
    category,
    onCategoryChange: (next: ReferenceDataCategory) =>
      navigate({ category: next, query: "" }),
    onFiltersChange: (next: string) => navigate({ category, query: next }),
    onInvalidPage: (next: number) => navigate({ category, page: next, query }),
    onPageChange: (next: number) => navigate({ category, page: next, query }),
    page,
    query,
  };
  const catalogue =
    category === "countries" ? (
      <CountriesCatalogue {...catalogueProps} />
    ) : category === "languages" ? (
      <LanguagesCatalogue {...catalogueProps} />
    ) : (
      <CurrenciesCatalogue {...catalogueProps} />
    );

  return catalogue;
}

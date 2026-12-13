"use client";

import { useId } from "react";
import { Badge, Tabs, type TableColumn } from "@template/ui-core";
import { AdminPageHeader } from "@/components/integration-status";
import {
  AdminForbidden,
  AdminListCard,
  AdminListPager,
  ADMIN_FILTERS_UNAVAILABLE,
  AdminListSearch,
  AdminListTable,
  AdminUnavailableHint,
} from "@/components/admin-patterns";
import {
  REFERENCE_DATA_CATEGORIES,
  type ReferenceDataCategory,
  type ReferenceDataFilters,
  type ReferenceDataModel,
  type ReferenceDataRow,
} from "./reference-data-model";

const categoryLabels: Readonly<Record<ReferenceDataCategory, string>> = {
  countries: "Countries",
  currencies: "Currencies",
  languages: "Languages",
};

const singularLabels: Readonly<Record<ReferenceDataCategory, string>> = {
  countries: "Country",
  currencies: "Currency",
  languages: "Language",
};

const categoryDescriptions: Readonly<Record<ReferenceDataCategory, string>> = {
  countries:
    "Enabled countries returned by the platform, including available flags and calling codes.",
  currencies:
    "Recognized active and inactive currencies. Status does not indicate payment support.",
  languages: "Languages currently supported by the platform.",
};

const CATEGORY_UNAVAILABLE = "Switching categories is not available yet.";

/**
 * Read-only reference data (reference `AdminReferenceDataPage`). The
 * category, search and page are controlled by the caller.
 */
export function ReferenceDataScreen({
  category,
  filters,
  model,
  onCategoryChange,
  onFiltersChange,
  onPageChange,
  onRetry,
}: Readonly<{
  category: ReferenceDataCategory;
  filters: ReferenceDataFilters;
  model: ReferenceDataModel;
  onCategoryChange?: (category: ReferenceDataCategory) => void;
  onFiltersChange?: (filters: ReferenceDataFilters) => void;
  onPageChange?: (page: number) => void;
  onRetry?: () => void;
}>) {
  const hintId = useId();
  if (model.state === "forbidden") {
    return (
      <AdminForbidden
        permission={model.permission}
        requestDetails={model.requestDetails}
        resourceLabel="Reference data"
      />
    );
  }
  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
        title="Reference data"
        description={`${categoryDescriptions[category]} Read-only here.`}
      />
      <AdminListCard
        hideTitle
        title="Reference values"
        toolbar={
          <div className="grid gap-3">
            <Tabs
              ariaLabel="Reference-data category"
              items={REFERENCE_DATA_CATEGORIES.map((value) => ({
                content: null,
                disabled: !onCategoryChange && value !== category,
                label: categoryLabels[value],
                value,
              }))}
              onValueChange={onCategoryChange}
              panelClassName="hidden"
              value={category}
            />
            <AdminListSearch
              describedBy={onFiltersChange ? undefined : hintId}
              label="Search reference data"
              onChange={
                onFiltersChange
                  ? (query) => onFiltersChange({ query })
                  : undefined
              }
              placeholder="Search code or name"
              value={filters.query}
            />
            {onCategoryChange && onFiltersChange ? null : (
              <AdminUnavailableHint id={hintId}>
                {[
                  onCategoryChange ? null : CATEGORY_UNAVAILABLE,
                  onFiltersChange ? null : ADMIN_FILTERS_UNAVAILABLE,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </AdminUnavailableHint>
            )}
          </div>
        }
        footer={
          <AdminListPager
            label="Reference-data pages"
            onPageChange={onPageChange}
            state={model}
          />
        }
      >
        <AdminListTable
          caption={`${categoryLabels[category]} reference data`}
          columns={referenceColumns(category)}
          emptyTitle={
            filters.query.trim() ? `No matching ${category}` : `No ${category}`
          }
          keyField={(row) => row.id}
          loadingLabel={`Loading ${category}`}
          onPageChange={onPageChange}
          onRetry={onRetry}
          state={model}
        />
      </AdminListCard>
    </section>
  );
}
function referenceColumns(
  category: ReferenceDataCategory,
): readonly TableColumn<ReferenceDataRow>[] {
  const columns: TableColumn<ReferenceDataRow>[] = [
    {
      header: "Code",
      cell: (row) => (
        <span className="flex items-center gap-2 font-mono text-[13px] whitespace-nowrap">
          {category === "countries" && row.flagUrl ? (
            // The backend URL can become unavailable independently of this read.
            // Hiding the broken image leaves the country code as the fallback.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt=""
              className="h-4 w-6 rounded-xs object-cover"
              loading="lazy"
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
              src={row.flagUrl}
            />
          ) : null}
          {row.code}
        </span>
      ),
    },
    {
      header: singularLabels[category],
      cell: (row) => row.name,
    },
  ];
  if (category === "countries") {
    columns.push({
      header: "Calling code",
      cell: (row) => row.dialCode ?? "Not available",
    });
  }
  if (category === "languages") {
    columns.push({
      header: "Native name",
      cell: (row) => row.nativeName ?? "Not available",
    });
  }
  if (category === "currencies") {
    columns.push({
      header: "Decimal places",
      cell: (row) =>
        row.decimalPlaces === null || row.decimalPlaces === undefined
          ? "Not available"
          : String(row.decimalPlaces),
    });
    columns.push({
      header: "Status",
      cell: (row) => (
        <Badge tone={row.status === "Active" ? "success" : "neutral"}>
          {row.status}
        </Badge>
      ),
    });
  }
  return columns;
}

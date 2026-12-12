import {
  financialDocumentCustomerMaxLength,
  financialDocumentNumberMaxLength,
  invoiceDisplayStatuses,
  invoiceSourceTypes,
  type AdminInvoicesListQuery,
  type FinancialDocumentSortDirection,
  type InvoiceDisplayStatus,
  type InvoiceSortField,
  type InvoiceSourceType,
} from "@template/api-client/admin-financial-documents";
import {
  isValidUtcDateRange,
  parseAdminRangePreset,
  resolveUtcRange,
  type AdminRangePreset,
  type UtcDateRange,
} from "@/components/admin-patterns";

/*
 * Invoice list URL state (CAF-FE-029). Every query-defining choice lives in
 * the URL, so a reload or a return from a detail page restores the same
 * list; continuation cursors are never stored (any change starts a new
 * cursor sequence). Unknown values are dropped, not guessed.
 */

export const INVOICE_LIST_LIMIT = 20;
export const INVOICE_NUMBER_MAX_LENGTH = financialDocumentNumberMaxLength;
export const INVOICE_CUSTOMER_MAX_LENGTH = financialDocumentCustomerMaxLength;

/** `""` is the backend default sort: newest issued first. */
export type InvoiceSortOption =
  "" | `${InvoiceSortField}:${FinancialDocumentSortDirection}`;

export type InvoiceListFilters = Readonly<{
  /** `""` lists every issued invoice; drafts only with `Draft`. */
  status: "" | InvoiceDisplayStatus;
  /** Issue date: `""` is any time. */
  range: "" | AdminRangePreset | "custom";
  from: string;
  to: string;
  number: string;
  customer: string;
  currency: string;
  source: "" | InvoiceSourceType;
  sort: InvoiceSortOption;
}>;

export const DEFAULT_INVOICE_FILTERS: InvoiceListFilters = {
  currency: "",
  customer: "",
  from: "",
  number: "",
  range: "",
  sort: "",
  source: "",
  status: "",
  to: "",
};

const PARAMS: Readonly<Record<keyof InvoiceListFilters, string>> = {
  currency: "currency",
  customer: "customer",
  from: "from",
  number: "number",
  range: "issued",
  sort: "sort",
  source: "source",
  status: "status",
  to: "to",
};

/** Sort choices besides the default; labels say the direction plainly. */
export const invoiceSortOptions: readonly Readonly<{
  value: Exclude<InvoiceSortOption, "">;
  label: string;
}>[] = [
  { label: "Oldest issued", value: "IssuedAt:Ascending" },
  { label: "Due soonest", value: "DueAt:Ascending" },
  { label: "Due latest", value: "DueAt:Descending" },
  { label: "Recently paid", value: "PaidAt:Descending" },
  { label: "Highest total", value: "Total:Descending" },
  { label: "Lowest total", value: "Total:Ascending" },
  { label: "Number (A–Z)", value: "Number:Ascending" },
  { label: "Number (Z–A)", value: "Number:Descending" },
];

type SearchParamsLike = Readonly<{ get(name: string): string | null }>;

const clean = (value: string | null | undefined) => value?.trim() ?? "";

const oneOf = <T extends string>(
  allowed: readonly T[],
  value: string,
): T | "" =>
  (allowed as readonly string[]).includes(value) ? (value as T) : "";

export function parseInvoiceSort(value: string): InvoiceSortOption {
  return invoiceSortOptions.some((option) => option.value === value)
    ? (value as InvoiceSortOption)
    : "";
}

export function parseInvoiceStatus(
  value: string,
): InvoiceListFilters["status"] {
  return oneOf(invoiceDisplayStatuses, value);
}

export function parseInvoiceSource(
  value: string,
): InvoiceListFilters["source"] {
  return oneOf(invoiceSourceTypes, value);
}

export function parseInvoiceRange(value: string): InvoiceListFilters["range"] {
  return value === "custom" ? "custom" : (parseAdminRangePreset(value) ?? "");
}

export function parseInvoiceFilters(
  params: SearchParamsLike,
): InvoiceListFilters {
  const from = clean(params.get(PARAMS.from));
  const to = clean(params.get(PARAMS.to));
  const range = parseInvoiceRange(clean(params.get(PARAMS.range)));
  const validCustom =
    range === "custom" && isValidUtcDateRange({ end: to, start: from });
  const currency = clean(params.get(PARAMS.currency)).toUpperCase();
  return {
    currency: /^[A-Z]{3}$/.test(currency) ? currency : "",
    customer: clean(params.get(PARAMS.customer)).slice(
      0,
      INVOICE_CUSTOMER_MAX_LENGTH,
    ),
    from: validCustom ? from : "",
    number: clean(params.get(PARAMS.number)).slice(
      0,
      INVOICE_NUMBER_MAX_LENGTH,
    ),
    range: range === "custom" && !validCustom ? "" : range,
    sort: parseInvoiceSort(clean(params.get(PARAMS.sort))),
    source: parseInvoiceSource(clean(params.get(PARAMS.source))),
    status: parseInvoiceStatus(clean(params.get(PARAMS.status))),
    to: validCustom ? to : "",
  };
}

/** Non-default filters only; custom dates only with a custom range. */
export function invoiceFiltersToSearchParams(
  filters: InvoiceListFilters,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of Object.keys(PARAMS) as (keyof InvoiceListFilters)[]) {
    if ((key === "from" || key === "to") && filters.range !== "custom") {
      continue;
    }
    const value = clean(filters[key]);
    if (value && value !== DEFAULT_INVOICE_FILTERS[key]) {
      params.set(PARAMS[key], value);
    }
  }
  return params;
}

export function hasActiveInvoiceFilters(filters: InvoiceListFilters): boolean {
  return invoiceFiltersToSearchParams(filters).toString() !== "";
}

export const isValidCustomRange = (
  filters: Pick<InvoiceListFilters, "from" | "to">,
) => isValidUtcDateRange({ end: filters.to, start: filters.from });

/**
 * Why an edited custom issue-date range cannot be applied, or `undefined`
 * when it is a valid inclusive UTC day range.
 */
export function customRangeProblem(
  dates: Pick<InvoiceListFilters, "from" | "to">,
): string | undefined {
  if (!dates.from || !dates.to) return "Choose both a start and an end date.";
  if (isValidCustomRange(dates)) return undefined;
  return isValidUtcDateRange({ end: dates.from, start: dates.from }) &&
    isValidUtcDateRange({ end: dates.to, start: dates.to })
    ? "The start date must be on or before the end date."
    : "Enter valid dates.";
}

/** The exclusive end of an inclusive UTC calendar day. */
export const nextUtcDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString();

/**
 * The inclusive UTC issue days the filters select, or `undefined` for any
 * time. Drafts have no issue date, so a draft list is never date-limited.
 * Presets resolve to whole UTC days, so the range (and the query key) stays
 * the same while further pages load during the day.
 */
export function resolveInvoiceIssuedRange(
  filters: InvoiceListFilters,
  now = new Date(),
): UtcDateRange | undefined {
  if (filters.status === "Draft" || filters.range === "") return undefined;
  if (filters.range === "custom") {
    const range = { end: filters.to, start: filters.from };
    return isValidUtcDateRange(range) ? range : undefined;
  }
  return resolveUtcRange(filters.range, now);
}

/** The backend list query (without cursor) for a filter state. */
export function invoiceListQuery(
  filters: InvoiceListFilters,
  now = new Date(),
): AdminInvoicesListQuery {
  const range = resolveInvoiceIssuedRange(filters, now);
  const [sortBy, sortDirection] = (filters.sort || "IssuedAt:Descending").split(
    ":",
  ) as [InvoiceSortField, FinancialDocumentSortDirection];
  const number = filters.number.trim();
  const customer = filters.customer.trim();
  return {
    currencyCode: filters.currency || undefined,
    customer: customer || undefined,
    issuedFromUtc: range ? `${range.start}T00:00:00Z` : undefined,
    issuedToUtc: range ? nextUtcDay(range.end) : undefined,
    limit: INVOICE_LIST_LIMIT,
    number: number || undefined,
    sortBy,
    sortDirection,
    sourceType: filters.source || undefined,
    status: filters.status || undefined,
  };
}

/**
 * A same-origin `/invoices` list destination (with its filters), or the
 * plain list. External origins, other paths and malformed values are
 * rejected, so `returnTo` can never redirect elsewhere.
 */
export function safeInvoicesReturnTo(value: string | null | undefined): string {
  if (!value) return "/invoices";
  try {
    const parsed = new URL(value, "https://admin.invalid");
    return parsed.origin === "https://admin.invalid" &&
      parsed.pathname === "/invoices"
      ? `${parsed.pathname}${parsed.search}`
      : "/invoices";
  } catch {
    return "/invoices";
  }
}

/** Detail URL that remembers the list it came from (when not the default). */
export function invoiceDetailHref(
  invoiceId: string,
  returnTo?: string,
): string {
  const base = `/invoices/${encodeURIComponent(invoiceId)}`;
  return returnTo && returnTo !== "/invoices"
    ? `${base}?returnTo=${encodeURIComponent(returnTo)}`
    : base;
}

export function invoiceReceiptHref(
  invoiceId: string,
  returnTo?: string,
): string {
  const base = `/invoices/${encodeURIComponent(invoiceId)}/receipt`;
  return returnTo && returnTo !== "/invoices"
    ? `${base}?returnTo=${encodeURIComponent(returnTo)}`
    : base;
}

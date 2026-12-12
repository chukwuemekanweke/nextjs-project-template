"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { AdminPageHeader } from "@/components/integration-status";
import {
  Avatar,
  Button,
  DownloadIcon,
  FormField,
  Input,
  formatMoney,
  type TableColumn,
} from "@template/ui-core";
import {
  ADMIN_RANGE_PRESETS,
  AdminFilterBar,
  AdminForbidden,
  AdminKpiCard,
  AdminKpiGrid,
  AdminListCard,
  AdminListSearch,
  AdminReference,
  AdminUnavailableHint,
  adminRangePresetLabels,
  formatUtcRange,
  type UtcDateRange,
} from "@/components/admin-patterns";
import {
  UNAVAILABLE_FILTER_DESCRIPTION,
  formatUtcDate,
  optionsUnavailableText,
  readyOptions,
  type AdminListState,
  type AdminOption,
  type AdminOptionsState,
} from "../admin-billing-shared/billing-model";
import {
  BillingListTable,
  BillingStatusBadge,
  FilterSelect,
  NotAvailable,
  UnavailableActionHint,
} from "../admin-billing-shared/billing-sections";
import {
  describeInvoiceStatus,
  invoiceSourceLabels,
  invoiceTitle,
  type AdminInvoiceRow,
  type AdminInvoiceSummary,
} from "./invoices-model";
import {
  DEFAULT_INVOICE_FILTERS,
  INVOICE_CUSTOMER_MAX_LENGTH,
  INVOICE_NUMBER_MAX_LENGTH,
  customRangeProblem,
  hasActiveInvoiceFilters,
  invoiceSortOptions,
  parseInvoiceRange,
  parseInvoiceSort,
  parseInvoiceSource,
  parseInvoiceStatus,
  type InvoiceListFilters,
} from "./invoices-url";

/*
 * Invoices list (reference `AdminInvoices*`, one responsive composition).
 * Presentation only: the live page owns URL filter state, the cursor list
 * read and Load More. Export stays disabled. Without `onFiltersChange` the
 * filters render disabled with their reason. Rows link to a detail page
 * only through a caller-supplied `detailHref` built from the invoice id
 * (drafts included: they have no number).
 */

export type { InvoiceListFilters } from "./invoices-url";

/** Backend status names as-is; `""` (All) omits the status (no drafts). */
const STATUS_OPTIONS: readonly AdminOption[] = [
  { label: "Issued", value: "Issued" },
  { label: "Overdue", value: "Overdue" },
  { label: "Paid", value: "Paid" },
  { label: "Void", value: "Void" },
  { label: "Draft", value: "Draft" },
];

const SOURCE_OPTIONS: readonly AdminOption[] = Object.entries(
  invoiceSourceLabels,
).map(([value, label]) => ({ label, value }));

const RANGE_OPTIONS: readonly AdminOption[] = [
  ...ADMIN_RANGE_PRESETS.map((preset) => ({
    label: `${adminRangePresetLabels[preset]} (UTC)`,
    value: preset,
  })),
  { label: "Custom range (UTC)", value: "custom" },
];

const DRAFT_RANGE_REASON =
  "Drafts have no issue date, so the issue-date filter does not apply.";

export function InvoicesScreen({
  currencyOptions,
  detailHref,
  filters = DEFAULT_INVOICE_FILTERS,
  hasNextPage = false,
  issuedRange,
  loadMoreError,
  loadingMore = false,
  onFiltersChange,
  onLoadMore,
  onPageChange,
  onRetry,
  state,
  summary,
}: Readonly<{
  /** Currency codes from the currency directory. */
  currencyOptions?: AdminOptionsState;
  /** Detail URL for a row; omit while the detail route does not exist. */
  detailHref?: (row: AdminInvoiceRow) => string;
  filters?: InvoiceListFilters;
  hasNextPage?: boolean;
  /** Resolved UTC issue days the list is limited to, for the caption. */
  issuedRange?: UtcDateRange;
  loadMoreError?: string;
  loadingMore?: boolean;
  onFiltersChange?: (filters: InvoiceListFilters) => void;
  /** Loads the next cursor page; replaces numbered pages when given. */
  onLoadMore?: () => void;
  onPageChange?: (page: number) => void;
  onRetry?: () => void;
  state: AdminListState<AdminInvoiceRow>;
  summary: AdminInvoiceSummary;
}>) {
  const id = useId();
  if (state.state === "forbidden") {
    return (
      <AdminForbidden
        permission={state.permission}
        requestDetails={state.requestDetails}
        resourceLabel="Invoices"
      />
    );
  }

  const live = Boolean(onFiltersChange) && state.state !== "unavailable";
  const change = live
    ? (patch: Partial<InvoiceListFilters>) =>
        onFiltersChange?.({ ...filters, ...patch })
    : undefined;
  const filterReason = live ? undefined : UNAVAILABLE_FILTER_DESCRIPTION;
  const draft = filters.status === "Draft";
  const hintId = `${id}-filters-hint`;
  const currencyChoices = readyOptions(currencyOptions);
  const currencyList =
    filters.currency &&
    !currencyChoices.some((option) => option.value === filters.currency)
      ? [
          ...currencyChoices,
          { label: filters.currency, value: filters.currency },
        ]
      : currencyChoices;
  const active = hasActiveInvoiceFilters(filters);

  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
        actions={
          <div className="grid justify-items-end gap-1 max-sm:justify-items-stretch">
            <Button
              aria-describedby="invoices-export-hint"
              disabled
              leadingIcon={<DownloadIcon />}
              size="sm"
              type="button"
              variant="secondary"
            >
              Export CSV
            </Button>
            <UnavailableActionHint id="invoices-export-hint">
              Export is not available yet.
            </UnavailableActionHint>
          </div>
        }
        description="View invoices and their associated payment receipts."
        title="Invoices & receipts"
      />
      <AdminKpiGrid>
        <AdminKpiCard label="Invoiced (30d)" metric={summary.invoiced} />
        <AdminKpiCard label="Collected (30d)" metric={summary.collected} />
        <AdminKpiCard label="Outstanding" metric={summary.outstanding} />
        <AdminKpiCard label="Overdue" metric={summary.overdue} />
      </AdminKpiGrid>
      <AdminListCard
        hideTitle
        title="Invoices"
        toolbar={
          <div className="grid gap-2">
            <AdminFilterBar label="Invoice filters">
              <AdminListSearch
                describedBy={filterReason ? hintId : undefined}
                label="Search invoice numbers"
                maxLength={INVOICE_NUMBER_MAX_LENGTH}
                onChange={change ? (number) => change({ number }) : undefined}
                placeholder="Invoice number"
                value={filters.number}
              />
              <AdminListSearch
                describedBy={filterReason ? hintId : undefined}
                label="Search customers"
                maxLength={INVOICE_CUSTOMER_MAX_LENGTH}
                onChange={
                  change ? (customer) => change({ customer }) : undefined
                }
                placeholder="Customer name or email"
                value={filters.customer}
              />
              <FilterSelect
                anyLabel="All except drafts"
                disabledReason={filterReason}
                id={`${id}-status`}
                label="Status"
                onChange={
                  change
                    ? (status) => change({ status: parseInvoiceStatus(status) })
                    : undefined
                }
                options={STATUS_OPTIONS}
                value={filters.status}
              />
              <IssueDateFilter
                change={change}
                disabledReason={
                  filterReason ?? (draft ? DRAFT_RANGE_REASON : undefined)
                }
                filters={filters}
              />
              <FilterSelect
                disabledReason={
                  filterReason ??
                  optionsUnavailableText(currencyOptions, "Currencies")
                }
                id={`${id}-currency`}
                label="Currency"
                onChange={
                  change ? (currency) => change({ currency }) : undefined
                }
                options={currencyList}
                value={filters.currency}
              />
              <FilterSelect
                disabledReason={filterReason}
                id={`${id}-source`}
                label="Source"
                onChange={
                  change
                    ? (source) => change({ source: parseInvoiceSource(source) })
                    : undefined
                }
                options={SOURCE_OPTIONS}
                value={filters.source}
              />
              <FilterSelect
                anyLabel="Newest issued"
                disabledReason={filterReason}
                id={`${id}-sort`}
                label="Sort"
                onChange={
                  change
                    ? (sort) => change({ sort: parseInvoiceSort(sort) })
                    : undefined
                }
                options={invoiceSortOptions}
                value={filters.sort}
              />
            </AdminFilterBar>
            {filterReason ? (
              <AdminUnavailableHint id={hintId}>
                {filterReason}
              </AdminUnavailableHint>
            ) : draft ? (
              <p className="text-caption text-fg-muted">
                Drafts are listed only with the Draft status and have no invoice
                number or issue date, so the issue-date filter does not apply.
                Your issue-date choice returns when you pick another status.
              </p>
            ) : issuedRange ? (
              <p className="text-caption text-fg-muted">
                Issue date {formatUtcRange(issuedRange)}
              </p>
            ) : null}
          </div>
        }
      >
        <BillingListTable
          caption="Invoices"
          columns={invoiceColumns(detailHref)}
          emptyDescription={
            active ? "Try a different search or clear some filters." : undefined
          }
          emptyTitle={
            active
              ? draft
                ? "No draft invoices match these filters"
                : "No invoices match these filters"
              : "No invoices yet"
          }
          keyField={(row) => row.id}
          loadingLabel="Loading invoices"
          onPageChange={onPageChange}
          onRetry={onRetry}
          paged={!onLoadMore}
          state={state}
        />
        {onLoadMore && state.state === "ready" && state.rows.length > 0 ? (
          <div className="border-border grid justify-items-center gap-2 border-t p-4">
            {loadMoreError ? (
              <p className="text-small text-danger" role="alert">
                {loadMoreError}
              </p>
            ) : null}
            <Button
              disabled={!hasNextPage || loadingMore}
              loading={loadingMore}
              onClick={onLoadMore}
              type="button"
              variant="secondary"
            >
              {loadMoreError
                ? "Retry loading more"
                : hasNextPage
                  ? "Load more invoices"
                  : "All invoices loaded"}
            </Button>
          </div>
        ) : null}
      </AdminListCard>
    </section>
  );
}

type DateDraft = Readonly<{ from: string; to: string }>;

/**
 * Issue-date filter. Presets and "Any time" apply at once; a custom range
 * is edited locally (incomplete or reversed values allowed while typing)
 * and reaches the URL and the query only through Apply, once valid. The
 * last applied range stays in force until then. For drafts the control is
 * inert and shows that it does not apply, while the applied choice is kept
 * in the filters and returns with a non-draft status.
 */
function IssueDateFilter({
  change,
  disabledReason,
  filters,
}: Readonly<{
  change?: (patch: Partial<InvoiceListFilters>) => void;
  disabledReason?: string;
  filters: InvoiceListFilters;
}>) {
  const id = useId();
  const committed = {
    from: filters.range === "custom" ? filters.from : "",
    range: filters.range,
    to: filters.range === "custom" ? filters.to : "",
  };
  const [synced, setSynced] = useState(committed);
  const [editing, setEditing] = useState(false);
  const [dates, setDates] = useState<DateDraft>(committed);
  const [attempted, setAttempted] = useState(false);
  // Follow a range applied elsewhere (Apply, a preset, the URL).
  if (
    committed.range !== synced.range ||
    committed.from !== synced.from ||
    committed.to !== synced.to
  ) {
    setSynced(committed);
    setDates(committed);
    setEditing(false);
    setAttempted(false);
  }

  const inert = Boolean(disabledReason) || !change;
  const notApplicable = Boolean(change) && Boolean(disabledReason);
  const showCustom = !disabledReason && (editing || filters.range === "custom");
  const problem = customRangeProblem(dates);
  const complete = Boolean(dates.from && dates.to);
  const shownProblem = attempted || complete ? problem : undefined;
  const errorId = `${id}-range-error`;

  function select(value: string) {
    const next = parseInvoiceRange(value);
    if (next === "custom") {
      setEditing(true);
      setAttempted(false);
      return;
    }
    setEditing(false);
    change?.({ from: "", range: next, to: "" });
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (problem) {
      setAttempted(true);
      return;
    }
    setEditing(false);
    change?.({ from: dates.from, range: "custom", to: dates.to });
  }

  return (
    <>
      <FilterSelect
        anyLabel={notApplicable ? "Not applicable to drafts" : "Any time"}
        disabledReason={disabledReason}
        id={`${id}-issued`}
        label="Issue date"
        onChange={inert ? undefined : select}
        options={RANGE_OPTIONS}
        value={notApplicable ? "" : editing ? "custom" : filters.range}
      />
      {showCustom ? (
        <form
          aria-label="Custom issue-date range"
          className="flex flex-wrap items-start gap-2"
          noValidate
          onSubmit={apply}
        >
          <FormField
            className="[&>label]:sr-only"
            inputId={`${id}-from`}
            label="Issue date from (UTC)"
          >
            <Input
              aria-describedby={shownProblem ? errorId : undefined}
              aria-invalid={shownProblem ? true : undefined}
              disabled={inert}
              id={`${id}-from`}
              onChange={(event) =>
                setDates({ ...dates, from: event.target.value })
              }
              type="date"
              value={dates.from}
            />
          </FormField>
          <FormField
            className="[&>label]:sr-only"
            inputId={`${id}-to`}
            label="Issue date to (UTC), included"
          >
            <Input
              aria-describedby={shownProblem ? errorId : undefined}
              aria-invalid={shownProblem ? true : undefined}
              disabled={inert}
              id={`${id}-to`}
              onChange={(event) =>
                setDates({ ...dates, to: event.target.value })
              }
              type="date"
              value={dates.to}
            />
          </FormField>
          <Button disabled={inert} size="sm" type="submit" variant="secondary">
            Apply
          </Button>
          {shownProblem ? (
            <p className="text-small text-danger basis-full" id={errorId}>
              {shownProblem}
            </p>
          ) : null}
        </form>
      ) : null}
    </>
  );
}

function invoiceColumns(
  detailHref?: (row: AdminInvoiceRow) => string,
): TableColumn<AdminInvoiceRow>[] {
  const columns: TableColumn<AdminInvoiceRow>[] = [
    {
      cell: (row) =>
        row.invoiceNumber ? (
          <span className="text-fg font-mono text-[13px] whitespace-nowrap">
            {row.invoiceNumber}
          </span>
        ) : (
          <NotAvailable
            label={
              row.displayStatus === "Draft" ? "Draft · no number" : "No number"
            }
          />
        ),
      header: "Invoice",
    },
    {
      cell: (row) =>
        row.customerName ? (
          <span className="flex min-w-[200px] items-center gap-3">
            <Avatar decorative name={row.customerName} size="sm" />
            <span className="grid min-w-0">
              <span className="text-fg font-medium break-words">
                {row.customerName}
              </span>
              {row.customerEmail ? (
                <span className="text-caption text-fg-subtle truncate">
                  {row.customerEmail}
                </span>
              ) : null}
            </span>
          </span>
        ) : (
          <NotAvailable />
        ),
      header: "Customer",
    },
    { cell: (row) => row.planLabel ?? <NotAvailable />, header: "Plan" },
    {
      align: "right",
      cell: (row) => (
        <span className="text-fg font-semibold whitespace-nowrap">
          {formatMoney(
            row.total,
            row.currencyCode,
            row.decimalPlaces === undefined
              ? {}
              : { decimalPlaces: row.decimalPlaces },
          )}
        </span>
      ),
      header: "Amount",
    },
    {
      cell: (row) => (
        <BillingStatusBadge status={describeInvoiceStatus(row.displayStatus)} />
      ),
      header: "Status",
    },
    {
      cell: (row) =>
        row.issuedAtUtc ? (
          <UtcDate value={row.issuedAtUtc} />
        ) : (
          <NotAvailable label="Not issued" />
        ),
      header: "Issued",
    },
    {
      cell: (row) =>
        row.dueAtUtc ? (
          <UtcDate value={row.dueAtUtc} />
        ) : (
          <NotAvailable label="No due date" />
        ),
      header: "Due",
    },
    {
      cell: (row) =>
        row.receiptNumber ? (
          <AdminReference value={row.receiptNumber} />
        ) : (
          <NotAvailable label="No receipt" />
        ),
      header: "Receipt",
    },
  ];
  if (detailHref) {
    columns.push({
      align: "right",
      cell: (row) => (
        <Link
          className="text-brand-ink font-medium hover:underline focus-visible:underline"
          href={detailHref(row)}
        >
          View<span className="sr-only"> {invoiceTitle(row)}</span>
        </Link>
      ),
      header: "Actions",
      hideHeader: true,
      mobileLabel: "",
    });
  }
  return columns;
}

function UtcDate({ value }: Readonly<{ value: string }>) {
  const text = formatUtcDate(value);
  return text ? (
    <time className="whitespace-nowrap" dateTime={value}>
      {text}
    </time>
  ) : (
    <NotAvailable />
  );
}

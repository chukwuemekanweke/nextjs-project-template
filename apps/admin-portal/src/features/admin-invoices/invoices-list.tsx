"use client";

import Link from "next/link";
import { AdminPageHeader } from "@/components/integration-status";
import {
  Avatar,
  Button,
  DownloadIcon,
  formatMinorUnits,
  type TableColumn,
} from "@template/ui-core";
import {
  AdminFilterBar,
  AdminForbidden,
  AdminKpiCard,
  AdminKpiGrid,
  AdminListCard,
  AdminRangeFilter,
  AdminReference,
  type AdminRangePreset,
  type UtcDateRange,
} from "@/components/admin-patterns";
import {
  UNAVAILABLE_FILTER_DESCRIPTION,
  formatUtcDate,
  type AdminListState,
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
  type AdminInvoiceRow,
  type AdminInvoiceSummary,
} from "./invoices-model";

/*
 * Invoices list (reference `AdminInvoices*`, one responsive composition).
 * No backend source exists (BE-DS-007, DR-160); the published route renders
 * sample documents. Export stays disabled; the status and date filters are
 * controlled and render disabled with their reason without
 * `onFiltersChange`. Rows link to a detail page only through a
 * caller-supplied `detailHref` built from the invoice id.
 */

export type InvoiceListFilters = Readonly<{
  status: string;
  range: AdminRangePreset;
}>;

const STATUS_OPTIONS = [
  { label: "Paid", value: "Paid" },
  { label: "Due", value: "Due" },
  { label: "Overdue", value: "Overdue" },
];

export function InvoicesScreen({
  detailHref,
  filters = { range: "30d", status: "" },
  filtersRange,
  onFiltersChange,
  onPageChange,
  onRetry,
  state,
  summary,
}: Readonly<{
  /** Detail URL for a row; omit while the detail route does not exist. */
  detailHref?: (row: AdminInvoiceRow) => string;
  filters?: InvoiceListFilters;
  /** UTC days the listed invoices cover, for the date chip. */
  filtersRange?: UtcDateRange;
  onFiltersChange?: (filters: InvoiceListFilters) => void;
  onPageChange?: (page: number) => void;
  onRetry?: () => void;
  state: AdminListState<AdminInvoiceRow>;
  summary: AdminInvoiceSummary;
}>) {
  if (state.state === "forbidden") {
    return (
      <AdminForbidden
        permission={state.permission}
        requestDetails={state.requestDetails}
        resourceLabel="Invoices"
      />
    );
  }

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
        description="Every invoice issued and the receipt for each payment."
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
          <AdminFilterBar label="Invoice filters">
            <FilterSelect
              anyLabel="All"
              disabledReason={
                onFiltersChange ? undefined : UNAVAILABLE_FILTER_DESCRIPTION
              }
              id="invoices-status"
              label="Status"
              onChange={
                onFiltersChange
                  ? (status) => onFiltersChange({ ...filters, status })
                  : undefined
              }
              options={STATUS_OPTIONS}
              value={filters.status}
            />
            <AdminRangeFilter
              disabled={!onFiltersChange}
              disabledReason={UNAVAILABLE_FILTER_DESCRIPTION}
              label="Date range"
              onChange={
                onFiltersChange
                  ? (range) => onFiltersChange({ ...filters, range })
                  : undefined
              }
              range={filtersRange}
              value={filters.range}
            />
          </AdminFilterBar>
        }
      >
        <BillingListTable
          caption="Invoices"
          columns={invoiceColumns(detailHref)}
          emptyTitle="No invoices yet"
          keyField={(row) => row.id}
          loadingLabel="Loading invoices"
          onPageChange={onPageChange}
          onRetry={onRetry}
          state={state}
        />
      </AdminListCard>
    </section>
  );
}

function invoiceColumns(
  detailHref?: (row: AdminInvoiceRow) => string,
): TableColumn<AdminInvoiceRow>[] {
  const columns: TableColumn<AdminInvoiceRow>[] = [
    {
      cell: (row) => (
        <span className="text-fg font-mono text-[13px] whitespace-nowrap">
          {row.invoiceNumber}
        </span>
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
          {formatMinorUnits(row.total, row.currencyCode)}
        </span>
      ),
      header: "Amount",
    },
    {
      cell: (row) => (
        <BillingStatusBadge status={describeInvoiceStatus(row.status)} />
      ),
      header: "Status",
    },
    { cell: (row) => <UtcDate value={row.issuedAtUtc} />, header: "Issued" },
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
          View<span className="sr-only"> invoice {row.invoiceNumber}</span>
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

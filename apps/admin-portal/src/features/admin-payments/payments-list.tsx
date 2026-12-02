"use client";

import Link from "next/link";
import { useId } from "react";
import { DashboardHeader } from "@template/dashboard-ui";
import {
  DownloadIcon,
  Button,
  FormField,
  Input,
  formatMinorUnits,
  type TableColumn,
} from "@template/ui-core";
import {
  AdminDateTime,
  AdminFilterBar,
  AdminForbidden,
  AdminListCard,
  AdminListSearch,
  AdminRangeFilter,
  AdminReference,
  AdminUnavailableHint,
} from "@/components/admin-patterns";
import {
  UNAVAILABLE_FILTER_DESCRIPTION,
  optionsUnavailableText,
  readyOptions,
  type AdminListState,
  type AdminOptionsState,
  type AdminOption,
} from "../admin-billing-shared/billing-model";
import {
  BillingListTable,
  BillingStatusBadge,
  FilterSelect,
  IntentButton,
  NotAvailable,
  UnavailableActionHint,
} from "../admin-billing-shared/billing-sections";
import {
  PAYMENT_SEARCH_MAX_LENGTH,
  describePaymentStatus,
  hasActivePaymentFilters,
  paymentIntentFilterOptions,
  paymentIntentLabel,
  parsePaymentIntent,
  parsePaymentStatus,
  paymentStatusFilterOptions,
  type AdminPaymentFilters,
  type AdminPaymentRow,
} from "./payments-model";

/*
 * Payment transactions list (reference `AdminPayments*`, one responsive
 * composition). Presentation only: the live page owns URL filter state and
 * the admin payment reads. CSV export remains unavailable. Without handlers
 * controls are inert with a visible reason.
 */

export const PAYMENTS_PAGE_TITLE = "Payments";

function optionsWithSelectedId(
  state: AdminOptionsState | undefined,
  selected: string,
  noun: string,
): readonly AdminOption[] {
  const options = readyOptions(state);
  return selected && !options.some((option) => option.value === selected)
    ? [...options, { label: `Selected ${noun} (${selected})`, value: selected }]
    : options;
}

export function PaymentsScreen({
  currencyOptions,
  detailHref,
  exportBusy = false,
  filters,
  onExport,
  onFiltersChange,
  onPageChange,
  onLoadMore,
  hasNextPage = false,
  loadingMore = false,
  loadMoreError,
  onRetry,
  providerOptions,
  state,
}: Readonly<{
  currencyOptions?: AdminOptionsState;
  /** Detail URL for a row. */
  detailHref?: (row: AdminPaymentRow) => string;
  exportBusy?: boolean;
  filters: AdminPaymentFilters;
  /** Requests an export of the filtered list; the caller performs it. */
  onExport?: () => void;
  onFiltersChange?: (filters: AdminPaymentFilters) => void;
  onPageChange?: (page: number) => void;
  onLoadMore?: () => void;
  hasNextPage?: boolean;
  loadingMore?: boolean;
  loadMoreError?: string;
  onRetry?: () => void;
  providerOptions?: AdminOptionsState;
  state: AdminListState<AdminPaymentRow>;
}>) {
  const id = useId();
  const exportHintId = `${id}-export-hint`;

  if (state.state === "forbidden") {
    return (
      <AdminForbidden
        permission={state.permission}
        requestDetails={state.requestDetails}
        resourceLabel="Payments"
      />
    );
  }

  const live = Boolean(onFiltersChange) && state.state !== "unavailable";
  const change = live
    ? (patch: Partial<AdminPaymentFilters>) =>
        onFiltersChange?.({ ...filters, ...patch })
    : undefined;
  const filterReason = live ? undefined : UNAVAILABLE_FILTER_DESCRIPTION;
  const searchHintId = `${id}-search-hint`;
  const canExport = Boolean(onExport) && state.state === "ready";

  return (
    <section className="grid gap-5 md:gap-6">
      <DashboardHeader
        actions={
          <div className="grid justify-items-end gap-1 max-sm:justify-items-stretch">
            <IntentButton
              busy={exportBusy}
              hintId={exportHintId}
              intent="exportCsv"
              leadingIcon={<DownloadIcon />}
              onAction={canExport ? onExport : undefined}
              size="sm"
              variant="secondary"
            >
              Export CSV
            </IntentButton>
            {canExport ? null : (
              <UnavailableActionHint id={exportHintId}>
                Export is not available yet.
              </UnavailableActionHint>
            )}
          </div>
        }
        description="Every payment transaction across providers."
        title={PAYMENTS_PAGE_TITLE}
      />
      <AdminListCard
        hideTitle
        title="Transactions"
        toolbar={
          <div className="grid gap-2">
            <AdminFilterBar label="Payment filters">
              <AdminListSearch
                describedBy={filterReason ? searchHintId : undefined}
                label="Search payments"
                maxLength={PAYMENT_SEARCH_MAX_LENGTH}
                onChange={change ? (query) => change({ query }) : undefined}
                placeholder="Merchant or provider reference"
                value={filters.query}
              />
              <AdminRangeFilter
                disabled={!change}
                disabledReason={filterReason}
                label="Created"
                onChange={change ? (range) => change({ range }) : undefined}
                onSelectCustom={
                  change ? () => change({ range: "custom" }) : undefined
                }
                value={filters.range}
              />
              {filters.range === "custom" ? (
                <>
                  <FormField
                    className="[&>label]:sr-only"
                    inputId={`${id}-from`}
                    label="Start date (UTC)"
                  >
                    <Input
                      disabled={!change}
                      id={`${id}-from`}
                      max={filters.to || undefined}
                      onChange={(event) =>
                        change?.({ from: event.target.value })
                      }
                      type="date"
                      value={filters.from}
                    />
                  </FormField>
                  <FormField
                    className="[&>label]:sr-only"
                    inputId={`${id}-to`}
                    label="End date (UTC)"
                  >
                    <Input
                      disabled={!change}
                      id={`${id}-to`}
                      min={filters.from || undefined}
                      onChange={(event) => change?.({ to: event.target.value })}
                      type="date"
                      value={filters.to}
                    />
                  </FormField>
                </>
              ) : null}
              <FilterSelect
                disabledReason={
                  filterReason ??
                  optionsUnavailableText(providerOptions, "Providers")
                }
                id={`${id}-provider`}
                label="Provider"
                onChange={
                  change ? (provider) => change({ provider }) : undefined
                }
                options={optionsWithSelectedId(
                  providerOptions,
                  filters.provider,
                  "provider",
                )}
                value={filters.provider}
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
                options={optionsWithSelectedId(
                  currencyOptions,
                  filters.currency,
                  "currency",
                )}
                value={filters.currency}
              />
              <FilterSelect
                disabledReason={filterReason}
                id={`${id}-intent`}
                label="Intent"
                onChange={
                  change
                    ? (intent) => change({ intent: parsePaymentIntent(intent) })
                    : undefined
                }
                options={paymentIntentFilterOptions}
                value={filters.intent}
              />
              <FilterSelect
                disabledReason={filterReason}
                id={`${id}-status`}
                label="Status"
                onChange={
                  change
                    ? (status) => change({ status: parsePaymentStatus(status) })
                    : undefined
                }
                options={paymentStatusFilterOptions}
                value={filters.status}
              />
            </AdminFilterBar>
            {filterReason ? (
              <AdminUnavailableHint id={searchHintId}>
                {filterReason}
              </AdminUnavailableHint>
            ) : null}
          </div>
        }
      >
        <BillingListTable
          caption="Payment transactions"
          columns={paymentColumns(detailHref)}
          emptyDescription={
            hasActivePaymentFilters(filters)
              ? "Try a different search or clear some filters."
              : undefined
          }
          emptyTitle={
            hasActivePaymentFilters(filters)
              ? "No payments match these filters"
              : "No payments yet"
          }
          keyField={(row) => row.id}
          loadingLabel="Loading payments"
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
                  ? "Load more payments"
                  : "All payments loaded"}
            </Button>
          </div>
        ) : null}
      </AdminListCard>
    </section>
  );
}

/** The eight reference columns, plus a "View" link when a route exists. */
export function paymentColumns(
  detailHref?: (row: AdminPaymentRow) => string,
): TableColumn<AdminPaymentRow>[] {
  const columns: TableColumn<AdminPaymentRow>[] = [
    {
      cell: (row) => <AdminReference value={row.merchantReference} />,
      header: "Reference",
    },
    {
      cell: (row) =>
        row.ownerDisplayName ? (
          <span className="text-fg font-medium">{row.ownerDisplayName}</span>
        ) : row.ownerId ? (
          <AdminReference value={row.ownerId} />
        ) : (
          <NotAvailable />
        ),
      header: "User",
    },
    { cell: (row) => row.providerName, header: "Provider" },
    { cell: (row) => paymentIntentLabel(row.intent), header: "Intent" },
    {
      align: "right",
      cell: (row) => (
        <span className="text-fg font-semibold whitespace-nowrap">
          {formatMinorUnits(row.amount, row.currencyCode)}
        </span>
      ),
      header: "Amount",
    },
    {
      cell: (row) => (
        <BillingStatusBadge status={describePaymentStatus(row.paymentStatus)} />
      ),
      header: "Status",
    },
    {
      cell: (row) => <AdminDateTime short value={row.createdAtUtc} />,
      header: "Created",
    },
    {
      cell: (row) =>
        row.completedAtUtc ? (
          <AdminDateTime short value={row.completedAtUtc} />
        ) : (
          <NotAvailable label="Not completed" />
        ),
      header: "Completed",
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
          View<span className="sr-only"> payment {row.merchantReference}</span>
        </Link>
      ),
      header: "Actions",
      hideHeader: true,
      mobileLabel: "",
    });
  }
  return columns;
}

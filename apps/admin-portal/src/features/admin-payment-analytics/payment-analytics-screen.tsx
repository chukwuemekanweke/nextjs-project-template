"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import {
  CardContent,
  DataTable,
  EmptyState,
  formatMinorUnits,
  type TableColumn,
} from "@template/ui-core";
import {
  AdminDonutChart,
  AdminListCard,
  AdminRangeFilter,
  adminOptionsUnavailableText,
  formatCompactMinorUnits,
  readyAdminOptions,
  type AdminOption,
  type AdminOptionsState,
  type AdminRangePreset,
} from "@/components/admin-patterns";
import {
  AnalyticsScreenLayout,
  AnalyticsScreenStateBoundary,
  AnalyticsSelect,
  type AnalyticsScreenState,
} from "../admin-analytics-shared/analytics-layout";
import { ReportedCurrencyNotice } from "../admin-analytics-shared/reported-currency-notice";
import {
  parsePaymentInterval,
  type PaymentAnalyticsFilters,
  type PaymentAnalyticsModel,
  type PaymentBreakdownRow,
} from "./payment-analytics-model";

const intervalOptions: readonly AdminOption[] = [
  { label: "Day", value: "day" },
  { label: "Week", value: "week" },
  { label: "Month", value: "month" },
];

const DESCRIPTION =
  "Volume, success and provider mix. Amounts are per currency.";
const FILTERS_UNAVAILABLE = "Payment analytics filters are not available yet.";

/**
 * Payment analytics (reference `AdminPaymentAnalytics`). Screen-level
 * loading, error, unavailable and forbidden states come from `state`;
 * currency and provider options come from their own reads. Preview-only
 * until CAF-FE-013 maps the admin aggregate read into this model.
 */
export function PaymentAnalyticsScreen({
  currencyOptions,
  filters,
  onFiltersChange,
  onRetry,
  providerOptions,
  state,
  transactionsHref,
}: Readonly<{
  currencyOptions?: AdminOptionsState;
  filters: PaymentAnalyticsFilters;
  onFiltersChange?: (filters: PaymentAnalyticsFilters) => void;
  onRetry?: () => void;
  providerOptions?: AdminOptionsState;
  state: AnalyticsScreenState<PaymentAnalyticsModel>;
  /** The payment transactions list (reference "View transactions"). */
  transactionsHref?: string;
}>) {
  return (
    <AnalyticsScreenStateBoundary
      description={DESCRIPTION}
      label="Payment analytics"
      onRetry={onRetry}
      state={state}
      title="Payment analytics"
    >
      {(model) => (
        <PaymentAnalyticsContent
          currencyOptions={currencyOptions}
          filters={filters}
          model={model}
          onFiltersChange={onFiltersChange}
          providerOptions={providerOptions}
          transactionsHref={transactionsHref}
        />
      )}
    </AnalyticsScreenStateBoundary>
  );
}

function PaymentAnalyticsContent({
  currencyOptions,
  filters,
  model,
  onFiltersChange,
  providerOptions,
  transactionsHref,
}: Readonly<{
  currencyOptions?: AdminOptionsState;
  filters: PaymentAnalyticsFilters;
  model: PaymentAnalyticsModel;
  onFiltersChange?: (filters: PaymentAnalyticsFilters) => void;
  providerOptions?: AdminOptionsState;
  transactionsHref?: string;
}>) {
  const wired = Boolean(onFiltersChange);
  const currency = model.reportedCurrencyCode;

  function changeRange(range: AdminRangePreset) {
    onFiltersChange?.({ ...filters, range });
  }

  function changeInterval(value: string) {
    const interval = parsePaymentInterval(value);
    if (interval) {
      onFiltersChange?.({ ...filters, interval });
    }
  }

  // Figures are formatted in the currency they were reported in, never in
  // a newly selected filter value that has not loaded yet.
  const formatAmount = (value: number) => formatMinorUnits(value, currency);

  return (
    <AnalyticsScreenLayout
      charts={[
        {
          data: model.volumeTrend,
          description: `Amounts in ${currency} · All dates in UTC`,
          formatAxisValue: (value) => formatCompactMinorUnits(value, currency),
          formatValue: formatAmount,
          id: "volume",
          kind: "bars",
          title: "Volume over time",
        },
      ]}
      description={DESCRIPTION}
      filterNotice={
        <ReportedCurrencyNotice
          reportedCurrencyCode={currency}
          requestedCurrencyCode={filters.currency}
        />
      }
      filters={
        <>
          <AdminRangeFilter
            disabledReason={FILTERS_UNAVAILABLE}
            onChange={wired ? changeRange : undefined}
            range={model.reportingRange}
            value={filters.range}
          />
          <AnalyticsSelect
            disabledReason={wired ? undefined : FILTERS_UNAVAILABLE}
            label="Interval"
            onChange={wired ? changeInterval : undefined}
            options={intervalOptions}
            value={filters.interval}
          />
          <AnalyticsSelect
            disabledReason={
              wired
                ? adminOptionsUnavailableText(currencyOptions, "Currencies")
                : FILTERS_UNAVAILABLE
            }
            label="Currency"
            onChange={
              wired
                ? (next) => onFiltersChange?.({ ...filters, currency: next })
                : undefined
            }
            options={readyAdminOptions(currencyOptions)}
            value={filters.currency}
          />
          <AnalyticsSelect
            allLabel="All"
            disabledReason={
              wired
                ? adminOptionsUnavailableText(providerOptions, "Providers")
                : FILTERS_UNAVAILABLE
            }
            label="Provider"
            onChange={
              wired
                ? (next) => onFiltersChange?.({ ...filters, provider: next })
                : undefined
            }
            options={readyAdminOptions(providerOptions)}
            value={filters.provider}
          />
        </>
      }
      metrics={model.metrics}
      title="Payment analytics"
    >
      {/* Reference: status donut beside the wider provider table. */}
      <div className="grid min-w-0 grid-cols-1 gap-5 md:gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <AdminDonutChart
          centerLabel="payments"
          data={model.statusBreakdown}
          title="By status"
        />
        <Breakdown
          actions={
            transactionsHref ? (
              <Link
                className="text-small text-brand-ink font-medium hover:underline"
                href={transactionsHref}
              >
                View transactions
              </Link>
            ) : undefined
          }
          nameHeader="Provider"
          rows={model.providers}
          title="By provider"
        />
      </div>
      <Breakdown
        nameHeader="Intent"
        rows={model.intents}
        title="By payment intent"
      />
    </AnalyticsScreenLayout>
  );
}

function Breakdown({
  actions,
  nameHeader,
  rows,
  title,
}: Readonly<{
  actions?: ReactNode;
  nameHeader: string;
  rows: readonly PaymentBreakdownRow[] | null;
  title: string;
}>) {
  return (
    <AdminListCard actions={actions} title={title}>
      {rows ? (
        // Stacked on phones (reference `.tp.m .tbl`): rows re-flow instead
        // of scrolling, so no unlabelled horizontal scroll region (DR-174).
        <DataTable
          caption={title}
          columns={breakdownColumns(nameHeader)}
          empty={<EmptyState title="No breakdown data" />}
          keyField={(row) => row.id}
          mobileLayout="stack"
          rows={rows}
          variant="embedded"
        />
      ) : (
        <CardContent>
          <p className="text-fg font-medium">Not available</p>
          <p className="text-small text-fg-muted">
            This breakdown isn&apos;t reported yet.
          </p>
        </CardContent>
      )}
    </AdminListCard>
  );
}

function breakdownColumns(
  nameHeader: string,
): readonly TableColumn<PaymentBreakdownRow>[] {
  return [
    {
      header: nameHeader,
      cell: (row) => <span className="text-fg font-medium">{row.label}</span>,
    },
    {
      header: "Count",
      align: "right",
      cell: (row) =>
        row.count === null
          ? "Not available"
          : row.count.toLocaleString("en-GB"),
    },
    {
      header: "Volume",
      align: "right",
      cell: (row) =>
        row.amountMinor === null
          ? "Not available"
          : formatMinorUnits(row.amountMinor, row.currencyCode),
    },
    {
      header: "Success rate",
      align: "right",
      cell: (row) => row.successRate ?? "Not available",
    },
  ];
}

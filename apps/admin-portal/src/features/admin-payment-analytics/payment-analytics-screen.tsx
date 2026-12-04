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
  AdminSectionBody,
  adminOptionsUnavailableText,
  formatCompactMinorUnits,
  readyAdminOptions,
  type AdminChartSelection,
  type AdminOption,
  type AdminOptionsState,
} from "@/components/admin-patterns";
import {
  AnalyticsReportingPeriodFields,
  AnalyticsScreenLayout,
  AnalyticsScreenStateBoundary,
  AnalyticsSelect,
  type AnalyticsChart,
  type AnalyticsScreenState,
} from "../admin-analytics-shared/analytics-layout";
import { ReportedCurrencyNotice } from "../admin-analytics-shared/reported-currency-notice";
import {
  paymentIntentFilterOptions,
  parsePaymentIntent,
  parsePaymentStatus,
  paymentStatusFilterOptions,
} from "../admin-payments/payments-model";
import {
  parsePaymentInterval,
  type PaymentAnalyticsFilters,
  type PaymentAnalyticsModel,
  type PaymentBreakdownRow,
  type PaymentBreakdownState,
} from "./payment-analytics-model";

const intervalOptions: readonly AdminOption[] = [
  { label: "Day", value: "day" },
  { label: "Week", value: "week" },
  { label: "Month", value: "month" },
  { label: "Year", value: "year" },
];

const DESCRIPTION =
  "Volume, success and provider mix. Amounts are per currency.";
const FILTERS_UNAVAILABLE = "Payment analytics filters are not available yet.";

/**
 * Payment analytics (reference `AdminPaymentAnalytics`). Screen-level
 * loading, error and forbidden states come from `state`; each chart and
 * breakdown carries its own read state. Currency and provider options come
 * from their own reads. Amounts are always shown in the reported currency.
 */
export function PaymentAnalyticsScreen({
  currencyOptions,
  filters,
  onFiltersChange,
  onRetry,
  onSelectPeriod,
  providerOptions,
  state,
  transactionsHref,
}: Readonly<{
  currencyOptions?: AdminOptionsState;
  filters: PaymentAnalyticsFilters;
  onFiltersChange?: (filters: PaymentAnalyticsFilters) => void;
  onRetry?: () => void;
  /** Opens the transactions of a timeline period (its link). */
  onSelectPeriod?: (href: string) => void;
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
          onRetry={onRetry}
          onSelectPeriod={onSelectPeriod}
          providerOptions={providerOptions}
          transactionsHref={model.transactionsHref ?? transactionsHref}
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
  onRetry,
  onSelectPeriod,
  providerOptions,
  transactionsHref,
}: Readonly<{
  currencyOptions?: AdminOptionsState;
  filters: PaymentAnalyticsFilters;
  model: PaymentAnalyticsModel;
  onFiltersChange?: (filters: PaymentAnalyticsFilters) => void;
  onRetry?: () => void;
  onSelectPeriod?: (href: string) => void;
  providerOptions?: AdminOptionsState;
  transactionsHref?: string;
}>) {
  const wired = Boolean(onFiltersChange);
  const currency = model.reportedCurrencyCode;
  const change = (patch: Partial<PaymentAnalyticsFilters>) =>
    onFiltersChange?.({ ...filters, ...patch });

  // Figures are formatted in the currency they were reported in, never in
  // a newly selected filter value that has not loaded yet.
  const formatAmount = (value: number) => formatMinorUnits(value, currency);
  const requestedCurrencyCode =
    readyAdminOptions(currencyOptions).find(
      (option) => option.value === filters.currency,
    )?.label ?? "";
  const periodSelection: AdminChartSelection | undefined =
    model.periods && model.periods.length > 0
      ? {
          disabledReason: "Transactions for a period can't be opened here.",
          hint: "Select a period to see its transactions",
          label: "Reporting period",
          onSelect: onSelectPeriod
            ? (category) => {
                const period = model.periods?.find(
                  (item) => item.label === category,
                );
                if (period) onSelectPeriod(period.href);
              }
            : undefined,
          selected: null,
        }
      : undefined;

  const charts: AnalyticsChart[] = [
    {
      data: model.volumeTrend,
      description: currency
        ? `Amounts in ${currency} · All dates in UTC`
        : "All dates in UTC",
      formatAxisValue: currency
        ? (value) => formatCompactMinorUnits(value, currency)
        : undefined,
      formatValue: currency ? formatAmount : undefined,
      id: "volume",
      kind: "bars",
      selection: periodSelection,
      title: "Volume over time",
    },
  ];
  if (model.countTrend) {
    charts.push({
      data: model.countTrend,
      description: currency
        ? `Payments in ${currency} · All dates in UTC`
        : "All dates in UTC",
      id: "count",
      kind: "line",
      selection: periodSelection,
      title: "Transactions over time",
    });
  }

  return (
    <AnalyticsScreenLayout
      charts={charts}
      description={DESCRIPTION}
      filterNotice={
        <>
          {currency ? (
            <ReportedCurrencyNotice
              reportedCurrencyCode={currency}
              requestedCurrencyCode={requestedCurrencyCode}
            />
          ) : null}
          {model.otherCurrencyCodes && model.otherCurrencyCodes.length > 0 ? (
            <p className="text-small text-fg-muted">
              {`Also reported in ${model.otherCurrencyCodes.join(", ")}. Choose a currency to see its amounts; amounts are never combined across currencies.`}
            </p>
          ) : null}
          {model.refreshing ? (
            <p className="text-small text-fg-muted" role="status">
              Updating figures for the selected filters…
            </p>
          ) : null}
        </>
      }
      filters={
        <>
          <AnalyticsReportingPeriodFields
            disabledReason={wired ? undefined : FILTERS_UNAVAILABLE}
            onChange={
              wired
                ? (period) =>
                    change({
                      customRange: period.customRange,
                      range: period.range,
                    })
                : undefined
            }
            reportedRange={model.reportingRange}
            value={{ customRange: filters.customRange, range: filters.range }}
          />
          <AnalyticsSelect
            disabledReason={wired ? undefined : FILTERS_UNAVAILABLE}
            label="Interval"
            onChange={
              wired
                ? (value) => {
                    const interval = parsePaymentInterval(value);
                    if (interval) change({ interval });
                  }
                : undefined
            }
            options={intervalOptions}
            value={filters.interval}
          />
          <AnalyticsSelect
            allLabel="All"
            disabledReason={
              wired
                ? adminOptionsUnavailableText(currencyOptions, "Currencies")
                : FILTERS_UNAVAILABLE
            }
            label="Currency"
            onChange={wired ? (next) => change({ currency: next }) : undefined}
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
            onChange={wired ? (next) => change({ provider: next }) : undefined}
            options={readyAdminOptions(providerOptions)}
            value={filters.provider}
          />
          <AnalyticsSelect
            allLabel="All"
            disabledReason={wired ? undefined : FILTERS_UNAVAILABLE}
            label="Intent"
            onChange={
              wired
                ? (next) => change({ intent: parsePaymentIntent(next) })
                : undefined
            }
            options={paymentIntentFilterOptions}
            value={filters.intent}
          />
          <AnalyticsSelect
            allLabel="All"
            disabledReason={wired ? undefined : FILTERS_UNAVAILABLE}
            label="Status"
            onChange={
              wired
                ? (next) => change({ status: parsePaymentStatus(next) })
                : undefined
            }
            options={paymentStatusFilterOptions}
            value={filters.status}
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
          description="Select a status to see its transactions"
          emptyMessage="No payments in this period."
          onRetry={onRetry}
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
          onRetry={onRetry}
          state={model.providers}
          title="By provider"
        />
      </div>
      <Breakdown
        nameHeader="Intent"
        onRetry={onRetry}
        state={model.intents}
        title="By payment intent"
      />
    </AnalyticsScreenLayout>
  );
}

function Breakdown({
  actions,
  nameHeader,
  onRetry,
  state,
  title,
}: Readonly<{
  actions?: ReactNode;
  nameHeader: string;
  onRetry?: () => void;
  state: PaymentBreakdownState;
  title: string;
}>) {
  return (
    <AdminListCard actions={actions} title={title}>
      {state.state === "ready" ? (
        // Stacked on phones (reference `.tp.m .tbl`): rows re-flow instead
        // of scrolling, so no unlabelled horizontal scroll region (DR-174).
        <DataTable
          caption={title}
          columns={breakdownColumns(nameHeader)}
          empty={<EmptyState title="No breakdown data" />}
          keyField={(row) => row.id}
          mobileLayout="stack"
          rows={state.rows}
          variant="embedded"
        />
      ) : state.state === "unavailable" ? (
        <CardContent>
          <p className="text-fg font-medium">Not available</p>
          <p className="text-small text-fg-muted">{state.reason}</p>
        </CardContent>
      ) : (
        <CardContent>
          <AdminSectionBody
            label={title.toLowerCase()}
            onRetry={onRetry}
            section={state}
          >
            {() => null}
          </AdminSectionBody>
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
      cell: (row) =>
        row.href ? (
          <Link
            className="text-brand-ink font-medium break-words hover:underline focus-visible:underline"
            href={row.href}
          >
            {row.label}
            <span className="sr-only"> — view transactions</span>
          </Link>
        ) : (
          <span className="text-fg font-medium break-words">{row.label}</span>
        ),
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
      header: "Successful volume",
      align: "right",
      cell: (row) =>
        row.amountMinor === null ? (
          "Not available"
        ) : (
          <span className="whitespace-nowrap">
            {formatMinorUnits(row.amountMinor, row.currencyCode)}
          </span>
        ),
    },
    {
      header: "Success rate",
      align: "right",
      cell: (row) => row.successRate ?? "Not available",
    },
  ];
}

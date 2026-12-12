"use client";

import Link from "next/link";
import {
  AdminDonutChart,
  adminOptionsUnavailableText,
  formatCompactMoney,
  readyAdminOptions,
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
import { formatAnalyticsAmount } from "../admin-analytics-shared/analytics-money";
import { ReportedCurrencyNotice } from "../admin-analytics-shared/reported-currency-notice";
import {
  parseSubscriptionAnalyticsInterval,
  type SubscriptionAnalyticsFilters,
  type SubscriptionAnalyticsModel,
} from "./subscription-analytics-model";

const DESCRIPTION =
  "Recurring revenue and renewal health. Complimentary allocations are excluded from revenue.";
const FILTERS_UNAVAILABLE =
  "Subscription analytics filters are not available yet.";

const intervalOptions: readonly AdminOption[] = [
  { label: "Day", value: "day" },
  { label: "Week", value: "week" },
  { label: "Month", value: "month" },
  { label: "Year", value: "year" },
];

const ownerOptions: AdminOptionsState = {
  options: [
    { label: "User", value: "Stakeholder" },
    { label: "Tenant", value: "Tenant" },
  ],
  state: "ready",
};

/**
 * Subscription analytics (reference `AdminSubscriptionAnalyticsPage`).
 * Screen-level states come from `state`; each chart carries its own read
 * state. Plan, tenant and currency options come from their own reads. Amounts are
 * only ever shown in the currency they were reported in.
 */
export function SubscriptionAnalyticsScreen({
  currencyOptions,
  filters,
  onFiltersChange,
  onRetry,
  planOptions,
  state,
  tenantOptions,
}: Readonly<{
  currencyOptions?: AdminOptionsState;
  filters: SubscriptionAnalyticsFilters;
  onFiltersChange?: (filters: SubscriptionAnalyticsFilters) => void;
  onRetry?: () => void;
  planOptions?: AdminOptionsState;
  state: AnalyticsScreenState<SubscriptionAnalyticsModel>;
  tenantOptions?: AdminOptionsState;
}>) {
  return (
    <AnalyticsScreenStateBoundary
      description={DESCRIPTION}
      label="Subscription analytics"
      onRetry={onRetry}
      state={state}
      title="Subscription analytics"
    >
      {(model) => (
        <SubscriptionAnalyticsContent
          currencyOptions={currencyOptions}
          filters={filters}
          model={model}
          onFiltersChange={onFiltersChange}
          onRetry={onRetry}
          planOptions={planOptions}
          tenantOptions={tenantOptions}
        />
      )}
    </AnalyticsScreenStateBoundary>
  );
}

function SubscriptionAnalyticsContent({
  currencyOptions,
  filters,
  model,
  onFiltersChange,
  onRetry,
  planOptions,
  tenantOptions,
}: Readonly<{
  currencyOptions?: AdminOptionsState;
  filters: SubscriptionAnalyticsFilters;
  model: SubscriptionAnalyticsModel;
  onFiltersChange?: (filters: SubscriptionAnalyticsFilters) => void;
  onRetry?: () => void;
  planOptions?: AdminOptionsState;
  tenantOptions?: AdminOptionsState;
}>) {
  const wired = Boolean(onFiltersChange);
  const change = (patch: Partial<SubscriptionAnalyticsFilters>) =>
    onFiltersChange?.({ ...filters, ...patch });

  function optionsReason(
    options: AdminOptionsState | undefined,
    noun: string,
  ): string | undefined {
    return wired
      ? adminOptionsUnavailableText(options, noun)
      : FILTERS_UNAVAILABLE;
  }

  // Figures are formatted in the currency they were reported in, never in
  // a newly selected filter value that has not loaded yet.
  const currency = model.reportedCurrencyCode;
  const decimalPlaces = model.reportedCurrencyDecimalPlaces;
  const charts: AnalyticsChart[] = [
    {
      data: model.mrrTrend,
      description: currency
        ? `Amounts in ${currency} · All dates in UTC`
        : "All dates in UTC",
      formatAxisValue: currency
        ? (value) => formatCompactMoney(value, currency)
        : undefined,
      formatValue: currency
        ? (value) => formatAnalyticsAmount(value, currency, decimalPlaces)
        : undefined,
      id: "mrr",
      kind: "area",
      title: "MRR over time",
    },
  ];
  if (model.activeTrend) {
    charts.push({
      data: model.activeTrend,
      description: "At the end of each period · All dates in UTC",
      id: "active",
      kind: "line",
      selection: model.activeSelection,
      title: "Active subscriptions",
    });
  }
  charts.push(
    {
      data: model.lifecycleTrend,
      id: "lifecycle",
      kind: "bars",
      selection: model.lifecycleSelection,
      title: "New vs churned",
    },
    {
      data: model.renewalTrend,
      description: model.renewalPipeline,
      id: "renewals",
      kind: "bars",
      selection: model.renewalSelection,
      title: "Renewals · successful vs failed",
    },
  );

  return (
    <AnalyticsScreenLayout
      actions={
        model.subscriptionsHref ? (
          <Link
            className="text-small text-brand-ink font-medium hover:underline"
            href={model.subscriptionsHref}
          >
            View subscriptions
          </Link>
        ) : undefined
      }
      chartColumns="auto"
      charts={charts}
      chartExtras={
        <>
          <AdminDonutChart
            centerLabel="active"
            data={model.planBreakdown}
            description="At period end · select a plan to list its subscriptions"
            emptyMessage="No active subscriptions at the end of this period."
            onRetry={onRetry}
            title="Active by plan"
          />
          <AdminDonutChart
            centerLabel="subscriptions"
            data={model.statusBreakdown}
            description="Latest status at period end, ended subscriptions included · cancel at period end counts as active"
            emptyMessage="No subscriptions match these filters."
            onRetry={onRetry}
            title="Subscription status distribution"
          />
        </>
      }
      description={DESCRIPTION}
      filterNotice={
        <>
          {currency ? (
            <ReportedCurrencyNotice
              reportedCurrencyCode={currency}
              requestedCurrencyCode=""
            />
          ) : null}
          {model.currencyRevenues && model.currencyRevenues.length > 0 ? (
            <div className="text-small text-fg-muted">
              <p>
                Recurring revenue is reported separately per currency and is
                never combined. Choose a currency to see its charts.
              </p>
              <ul aria-label="Recurring revenue by currency">
                {model.currencyRevenues.map((row) => (
                  <li key={row.currencyId}>
                    {`${row.currencyCode}: MRR ${row.mrr} · ARR ${row.arr}`}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {model.reportingNotice ? (
            <p className="text-small text-fg-muted">{model.reportingNotice}</p>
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
                    const interval = parseSubscriptionAnalyticsInterval(value);
                    if (interval) change({ interval });
                  }
                : undefined
            }
            options={intervalOptions}
            value={filters.interval}
          />
          <AnalyticsSelect
            allLabel="All"
            disabledReason={optionsReason(planOptions, "Plans")}
            label="Plan"
            onChange={wired ? (plan) => change({ plan }) : undefined}
            options={readyAdminOptions(planOptions)}
            value={filters.plan}
          />
          <AnalyticsSelect
            allLabel="All"
            disabledReason={wired ? undefined : FILTERS_UNAVAILABLE}
            label="Owner"
            onChange={
              wired
                ? (owner) =>
                    change({
                      owner:
                        owner === "Stakeholder" || owner === "Tenant"
                          ? owner
                          : "",
                    })
                : undefined
            }
            options={readyAdminOptions(ownerOptions)}
            value={filters.owner}
          />
          <AnalyticsSelect
            allLabel="All"
            disabledReason={optionsReason(tenantOptions, "Tenants")}
            label="Tenant"
            onChange={wired ? (tenant) => change({ tenant }) : undefined}
            options={readyAdminOptions(tenantOptions)}
            value={filters.tenant}
          />
          <AnalyticsSelect
            allLabel="All"
            disabledReason={optionsReason(currencyOptions, "Currencies")}
            label="Currency"
            onChange={wired ? (next) => change({ currency: next }) : undefined}
            options={readyAdminOptions(currencyOptions)}
            value={filters.currency}
          />
        </>
      }
      metrics={model.metrics}
      title="Subscription analytics"
    />
  );
}

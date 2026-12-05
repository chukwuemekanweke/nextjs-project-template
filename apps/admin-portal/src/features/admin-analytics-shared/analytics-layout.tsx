"use client";

import { useId, type ReactNode } from "react";
import { AdminPageHeader } from "@/components/integration-status";
import { Card, CardContent, Input, cn } from "@template/ui-core";
import {
  ADMIN_FILTERS_UNAVAILABLE,
  AdminChartSection,
  AdminChipSelect,
  AdminFilterBar,
  AdminForbidden,
  AdminKpiCard,
  AdminKpiGrid,
  AdminRangeFilter,
  AdminSectionBody,
  isValidUtcDateRange,
  type AdminChartData,
  type AdminChartKind,
  type AdminChartSelection,
  type AdminForbiddenState,
  type AdminMetric,
  type AdminOption,
  type AdminRangePreset,
  type AdminReportingRange,
  type AdminSection,
  type UtcDateRange,
} from "@/components/admin-patterns";

/** Screen-level read state: a section, or a backend 403 for the screen. */
export type AnalyticsScreenState<T> = AdminSection<T> | AdminForbiddenState;

/**
 * Renders `AdminForbidden` (with the backend's permission and safe request
 * details), the header plus a loading/error/unavailable card, or the ready
 * screen.
 */
export function AnalyticsScreenStateBoundary<T>({
  children,
  description,
  label,
  onRetry,
  state,
  title,
}: Readonly<{
  children: (data: T) => ReactNode;
  description: string;
  label: string;
  onRetry?: () => void;
  state: AnalyticsScreenState<T>;
  title: string;
}>) {
  if (state.state === "forbidden") {
    return (
      <AdminForbidden
        permission={state.permission}
        requestDetails={state.requestDetails}
        resourceLabel={label}
      />
    );
  }
  if (state.state === "ready") {
    return <>{children(state.data)}</>;
  }
  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader description={description} title={title} />
      <Card>
        <CardContent>
          <AdminSectionBody
            label={label.toLowerCase()}
            onRetry={onRetry}
            section={state}
          >
            {() => null}
          </AdminSectionBody>
        </CardContent>
      </Card>
    </section>
  );
}

export type AnalyticsMetric = Readonly<{
  id: string;
  label: string;
  metric: AdminMetric;
  icon?: ReactNode;
  /** Opens the records behind the figure (drill-down). */
  onSelect?: () => void;
  /** Accessible purpose of `onSelect`. */
  selectLabel?: string;
}>;

export type AnalyticsChart = Readonly<{
  id: string;
  title: string;
  description?: ReactNode;
  /** Header controls or links (for example a granularity switch). */
  actions?: ReactNode;
  kind: AdminChartKind;
  data: AdminChartData;
  formatValue?: (value: number) => string;
  formatAxisValue?: (value: number) => string;
  selection?: AdminChartSelection;
}>;

/**
 * Reference KPI rows: up to four tiles in one row; more are split into two
 * balanced rows (7 → 4 + 3, 8 → 4 + 4) so each row fills the width instead
 * of leaving an empty slot.
 */
export function kpiRows<T>(metrics: readonly T[]): T[][] {
  if (metrics.length === 0) return [];
  if (metrics.length <= 4) return [[...metrics]];
  const first = Math.ceil(metrics.length / 2);
  return [metrics.slice(0, first), metrics.slice(first)];
}

/** Reference `.g2`: as many columns of at least 340px as fit. */
export const ANALYTICS_AUTO_GRID =
  "md:grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))]";

/**
 * Reference analytics page: header (with reporting controls as actions),
 * an optional row of compact filter chips, the KPI row, then charts — one
 * per row (reference full-width chart cards), two side by side from `xl`
 * when `chartColumns` is 2, or the reference auto-fit row (`.g2`, cards of
 * at least 340px) when it is "auto" — and the screen's own sections.
 */
export function AnalyticsScreenLayout({
  actions,
  chartColumns = 1,
  chartExtras,
  charts,
  children,
  description,
  filterNotice,
  filters,
  metrics,
  title,
}: Readonly<{
  actions?: ReactNode;
  chartColumns?: 1 | 2 | "auto";
  charts: readonly AnalyticsChart[];
  /** Further cards in the chart grid after the charts (for example a donut). */
  chartExtras?: ReactNode;
  children?: ReactNode;
  description: string;
  /** One short line under the filters, for example the reporting currency. */
  filterNotice?: ReactNode;
  filters?: ReactNode;
  metrics: readonly AnalyticsMetric[];
  title: string;
}>) {
  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
        actions={actions}
        description={description}
        title={title}
      />
      {filters || filterNotice ? (
        <div className="-mt-1 grid gap-2 md:-mt-2">
          {filters ? (
            <AdminFilterBar label={`${title} filters`}>
              {filters}
            </AdminFilterBar>
          ) : null}
          {filterNotice}
        </div>
      ) : null}
      {kpiRows(metrics).map((row) => (
        <AdminKpiGrid key={row[0]!.id}>
          {row.map((item) => (
            <AdminKpiCard
              icon={item.icon}
              key={item.id}
              label={item.label}
              metric={item.metric}
              onSelect={item.onSelect}
              selectLabel={item.selectLabel}
            />
          ))}
        </AdminKpiGrid>
      ))}
      {charts.length > 0 || chartExtras ? (
        <div
          className={cn(
            "grid min-w-0 gap-5 md:gap-6",
            chartColumns === 2 && charts.length > 1 && "xl:grid-cols-2",
            chartColumns === "auto" && ANALYTICS_AUTO_GRID,
          )}
        >
          {charts.map((chart) => (
            <AdminChartSection
              actions={chart.actions}
              data={chart.data}
              description={chart.description}
              formatAxisValue={chart.formatAxisValue}
              formatValue={chart.formatValue}
              key={chart.id}
              kind={chart.kind}
              selection={chart.selection}
              title={chart.title}
            />
          ))}
          {chartExtras}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/**
 * Controlled compact filter chip ("Currency: NGN ⌄") over source-supplied
 * options. A value that is not one of the options is never shown as
 * selected, and only option values are reported. `allLabel` adds an "all"
 * choice with the value "". Without `onChange`, or with a `disabledReason`,
 * the chip is inert and the reason is linked with `aria-describedby`.
 */
export function AnalyticsSelect({
  allLabel,
  disabledReason,
  label,
  onChange,
  options,
  value,
}: Readonly<{
  allLabel?: string;
  disabledReason?: string;
  label: string;
  onChange?: (value: string) => void;
  options: readonly AdminOption[];
  value: string;
}>) {
  const choices = allLabel
    ? [{ label: allLabel, value: "" }, ...options]
    : options;
  const reason = selectUnavailableReason(disabledReason, onChange, choices);
  return (
    <AdminChipSelect
      disabledReason={reason}
      label={label}
      onChange={reason ? undefined : onChange}
      options={choices}
      placeholder="Select…"
      value={value}
    />
  );
}

function selectUnavailableReason(
  disabledReason: string | undefined,
  onChange: ((value: string) => void) | undefined,
  choices: readonly AdminOption[],
): string | undefined {
  if (disabledReason) {
    return disabledReason;
  }
  if (!onChange) {
    return ADMIN_FILTERS_UNAVAILABLE;
  }
  if (choices.length === 0) {
    return "No options to choose from.";
  }
  return undefined;
}

/** A reporting period: a preset, or explicit UTC dates when "custom". */
export type AnalyticsReportingPeriod = Readonly<{
  range: AdminReportingRange;
  customRange: UtcDateRange;
}>;

/**
 * Reporting-period chip (reference calendar button) plus, when "custom" is
 * chosen, inclusive UTC start and end dates. Only a valid range (real
 * dates, start ≤ end) is reported; `reportedRange` is the range the shown
 * figures cover and is what the chip displays.
 */
export function AnalyticsReportingPeriodFields({
  disabledReason,
  onChange,
  reportedRange,
  value,
}: Readonly<{
  disabledReason?: string;
  onChange?: (value: AnalyticsReportingPeriod) => void;
  reportedRange?: UtcDateRange;
  value: AnalyticsReportingPeriod;
}>) {
  function selectPreset(range: AdminRangePreset) {
    onChange?.({ ...value, range });
  }

  function selectCustom() {
    onChange?.({ ...value, range: "custom" });
  }

  function changeCustomRange(customRange: UtcDateRange) {
    onChange?.({ ...value, customRange });
  }

  return (
    <>
      <AdminRangeFilter
        disabledReason={disabledReason ?? ADMIN_FILTERS_UNAVAILABLE}
        onChange={onChange ? selectPreset : undefined}
        onSelectCustom={onChange ? selectCustom : undefined}
        range={reportedRange}
        value={value.range}
      />
      {value.range === "custom" ? (
        <UtcDateRangeFields
          onChange={onChange ? changeCustomRange : undefined}
          value={value.customRange}
        />
      ) : null}
    </>
  );
}

/** Compact inclusive UTC start/end dates for a custom reporting period. */
export function UtcDateRangeFields({
  onChange,
  value,
}: Readonly<{
  onChange?: (value: UtcDateRange) => void;
  value: UtcDateRange;
}>) {
  const id = useId();
  const hintId = `${id}-hint`;

  function changeDate(part: keyof UtcDateRange, next: string) {
    const candidate = { ...value, [part]: next };
    if (isValidUtcDateRange(candidate)) {
      onChange?.(candidate);
    }
  }

  return (
    <div
      aria-describedby={hintId}
      className="flex flex-wrap items-center gap-2"
      role="group"
    >
      <label className="sr-only" htmlFor={`${id}-start`}>
        Start date
      </label>
      <Input
        aria-describedby={hintId}
        className="min-h-[38px] w-auto py-1.5"
        disabled={!onChange}
        id={`${id}-start`}
        max={value.end}
        onChange={(event) => changeDate("start", event.target.value)}
        type="date"
        value={value.start}
      />
      <span aria-hidden="true" className="text-fg-subtle">
        –
      </span>
      <label className="sr-only" htmlFor={`${id}-end`}>
        End date
      </label>
      <Input
        aria-describedby={hintId}
        className="min-h-[38px] w-auto py-1.5"
        disabled={!onChange}
        id={`${id}-end`}
        min={value.start}
        onChange={(event) => changeDate("end", event.target.value)}
        type="date"
        value={value.end}
      />
      <span className="sr-only" id={hintId}>
        {onChange ? "UTC calendar dates" : ADMIN_FILTERS_UNAVAILABLE}
      </span>
    </div>
  );
}

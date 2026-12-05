"use client";

import {
  ChartFrame,
  ChartLegend,
  chartColors,
  chartSeriesColor,
  type ChartSeries,
} from "@template/dashboard-ui/charts";
import { cn } from "@template/ui-core";
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  CHART_HEIGHT,
  CHART_WIDTH,
  areaPath,
  categoryBand,
  groupedBars,
  linePath,
  niceTicks,
  pointX,
  xLabelIndexes,
  xPercent,
  yFor,
  yPercent,
  type ChartKind,
  type ChartValue,
} from "./chart-geometry";

/*
 * Admin chart section (reference `svg.chart` cards): `ChartFrame` (title,
 * reporting context, header legend or controls, state, text summary) around
 * a token-coloured SVG plot with visible numeric and category axes, an
 * optional area fill, grouped bars, a hover/focus tooltip and direct period
 * selection, plus a visually hidden data table so every figure is available
 * without the picture. No charting library (TD-10).
 */

export type AdminChartSeries = Readonly<{
  label: string;
  /** Theme series colour 1–4. */
  series: ChartSeries;
  /** One value per category; `null` is a missing point, never zero. */
  values: readonly ChartValue[];
}>;

export type AdminChartData =
  | Readonly<{
      state: "ready";
      /** Category labels (x axis), for example UTC dates. */
      categories: readonly string[];
      series: readonly AdminChartSeries[];
      /** Text alternative: what the chart shows and its key takeaway. */
      summary: string;
    }>
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "empty"; message?: string }>
  | Readonly<{ state: "unavailable"; reason: string }>
  | Readonly<{ state: "error"; message: string }>;

/** `area` is a line with the reference's 12% fill under it. */
export type AdminChartKind = ChartKind;

/**
 * Controlled drill-down: the page owns the selected category and loads the
 * matching records. The chart only reports the intent; its periods are
 * selected directly on the plot (one tab stop, arrow keys between periods).
 */
export type AdminChartSelection = Readonly<{
  /** Accessible name of the period group, for example "Registration period". */
  label: string;
  /** The selected category label, or `null` for none. */
  selected: string | null;
  /**
   * `null` clears the selection. Omit when records cannot be loaded.
   * `index` is the period's position (labels can repeat, for example the
   * same day in two years of a 366-day range).
   */
  onSelect?: (category: string | null, index: number) => void;
  /** Why selection is inert; shown in the header when `onSelect` is missing. */
  disabledReason?: string;
  /** Header instruction, for example "Click a day to see who was active". */
  hint?: string;
  /**
   * Bars only: select one series in one period (for example "Churned" on
   * 3 Dec) instead of the whole period. Each period's band is split evenly
   * between its series, so every bar has a target wider than the bar.
   */
  onSelectSeries?: (category: string, series: string, index: number) => void;
  /**
   * Makes the legend entries buttons that select one series across the
   * whole chart (for example every failed renewal in the period).
   */
  onSelectLegend?: (series: string) => void;
}>;

const numberFormat = new Intl.NumberFormat("en-GB");
// en-US: "2.5M" in every ICU build (en-GB data varies between "M" and "m").
const compactFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
  notation: "compact",
});

/** Plain grouped numbers; compact (1.2M) from a million. */
export function formatAxisNumber(value: number): string {
  return Math.abs(value) >= 1_000_000
    ? compactFormat.format(value)
    : numberFormat.format(value);
}

const MAX_X_LABELS = 8;

export function AdminChartSection({
  actions,
  data,
  description,
  formatAxisValue = formatAxisNumber,
  formatValue = (value) => numberFormat.format(value),
  kind,
  onRetry,
  selection,
  title,
}: Readonly<{
  /** Header controls or links, for example a granularity switch. */
  actions?: ReactNode;
  data: AdminChartData;
  /** Reporting context under the title, for example "All dates in UTC". */
  description?: ReactNode;
  /** Formats y-axis ticks (default: grouped numbers, compact from 1M). */
  formatAxisValue?: (value: number) => string;
  /** Formats values in the tooltip and the accessible data table. */
  formatValue?: (value: number) => string;
  kind: AdminChartKind;
  onRetry?: () => void;
  selection?: AdminChartSelection;
  title: string;
}>) {
  const frameState = data.state === "unavailable" ? "empty" : data.state;
  const ready = data.state === "ready" ? data : null;
  const showLegend = ready ? kind === "bars" || ready.series.length > 1 : false;
  const interactive = Boolean(
    ready && (selection?.onSelect || selection?.onSelectSeries),
  );
  const headerHint = selection
    ? selection.onSelect || selection.onSelectSeries
      ? selection.hint
      : selection.disabledReason
    : undefined;
  // Actions (for example "Open report") stay available in every state;
  // the hint and legend describe a plot, so they need one.
  const header =
    (ready && (showLegend || headerHint)) || actions ? (
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-2 max-md:w-full max-md:justify-start">
        {ready && headerHint ? (
          <span className="text-small text-fg-muted">{headerHint}</span>
        ) : null}
        {ready && showLegend ? (
          selection?.onSelectLegend ? (
            <SelectableLegend
              items={ready.series}
              onSelect={selection.onSelectLegend}
            />
          ) : (
            <ChartLegend
              items={ready.series.map(({ label, series }) => ({
                label,
                series,
              }))}
            />
          )
        ) : null}
        {actions}
      </div>
    ) : undefined;

  return (
    // Fills its grid cell so cards in one row share a height.
    <div
      className="flex min-w-0 flex-col"
      data-chart={title}
      data-state={data.state}
    >
      <ChartFrame
        actions={header}
        className="flex-1"
        decorativePlot={!interactive}
        description={description}
        emptyMessage={
          data.state === "unavailable"
            ? data.reason
            : data.state === "empty"
              ? (data.message ?? "No data for this period.")
              : undefined
        }
        errorMessage={data.state === "error" ? data.message : undefined}
        onRetry={onRetry}
        state={frameState}
        summary={chartSummary(title, data)}
        title={title}
      >
        {ready ? (
          <ChartPlot
            categories={ready.categories}
            formatAxisValue={formatAxisValue}
            formatValue={formatValue}
            kind={kind}
            selection={selection}
            series={ready.series}
          />
        ) : null}
      </ChartFrame>
      {ready ? (
        <ChartDataTable
          categories={ready.categories}
          formatValue={formatValue}
          series={ready.series}
          title={title}
        />
      ) : null}
    </div>
  );
}

/** The figure caption for each state; ready charts use the data summary. */
export function chartSummary(title: string, data: AdminChartData): string {
  switch (data.state) {
    case "ready":
      return data.summary;
    case "loading":
      return `${title}: loading.`;
    case "empty":
      return `${title}: ${data.message ?? "no data for this period."}`;
    case "unavailable":
      return `${title}: not available. ${data.reason}`;
    case "error":
      return `${title}: could not be loaded.`;
  }
}

function ChartPlot({
  categories,
  formatAxisValue,
  formatValue,
  kind,
  selection,
  series,
}: Readonly<{
  categories: readonly string[];
  formatAxisValue: (value: number) => string;
  formatValue: (value: number) => string;
  kind: AdminChartKind;
  selection?: AdminChartSelection;
  series: readonly AdminChartSeries[];
}>) {
  const values = series.map((item) => item.values);
  const integer = values
    .flat()
    .every((value) => value === null || Number.isInteger(value));
  const ticks = niceTicks(values, { integer });
  const max = ticks.at(-1) ?? 1;
  const count = categories.length;
  const selectedIndex = selection?.selected
    ? categories.indexOf(selection.selected)
    : -1;
  const [hovered, setHovered] = useState<number | null>(null);
  const labels = xLabelIndexes(count, MAX_X_LABELS);
  const marker = hovered ?? (selectedIndex >= 0 ? selectedIndex : null);

  function valueText(index: number): string {
    return series
      .map(({ label, values: points }) => {
        const value = points[index];
        return `${label} ${value === null || value === undefined ? "not reported" : formatValue(value)}`;
      })
      .join(", ");
  }

  return (
    <div
      className="grid size-full grid-cols-[auto_minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] gap-x-2.5"
      data-chart-plot=""
    >
      <YAxis format={formatAxisValue} max={max} ticks={ticks} />
      <div className="relative min-h-0" onPointerLeave={() => setHovered(null)}>
        <svg
          aria-hidden="true"
          className="absolute inset-0 size-full overflow-visible"
          focusable="false"
          preserveAspectRatio="none"
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        >
          {selectedIndex >= 0 ? (
            <SelectedBand count={count} index={selectedIndex} kind={kind} />
          ) : null}
          <g stroke={chartColors.grid} strokeWidth={1}>
            {ticks.map((tick) => (
              <line
                data-grid-line=""
                key={tick}
                vectorEffect="non-scaling-stroke"
                x1={0}
                x2={CHART_WIDTH}
                y1={yFor(tick, max)}
                y2={yFor(tick, max)}
              />
            ))}
          </g>
          {kind === "bars" ? (
            <Bars count={count} max={max} series={series} />
          ) : (
            <Lines area={kind === "area"} max={max} series={series} />
          )}
          {kind !== "bars" && marker !== null ? (
            <line
              stroke={chartColors.axis}
              strokeDasharray="3 3"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              x1={pointX(marker, count, kind)}
              x2={pointX(marker, count, kind)}
              y1={0}
              y2={CHART_HEIGHT}
            />
          ) : null}
        </svg>
        {kind !== "bars" && marker !== null ? (
          <PointMarkers
            count={count}
            index={marker}
            kind={kind}
            max={max}
            series={series}
          />
        ) : null}
        <HitAreas
          categories={categories}
          formatValue={formatValue}
          kind={kind}
          onHover={setHovered}
          selectedIndex={selectedIndex}
          selection={selection}
          series={series}
          valueText={valueText}
        />
        {hovered !== null ? (
          <ChartTooltip
            category={categories[hovered] ?? ""}
            formatValue={formatValue}
            index={hovered}
            left={xPercent(pointX(hovered, count, kind))}
            series={series}
          />
        ) : null}
      </div>
      <div aria-hidden="true" />
      <div aria-hidden="true" className="relative mt-2 h-4" data-x-axis="">
        {labels.all.map((index) => (
          <span
            className={cn(
              "text-chart-axis absolute top-0 -translate-x-1/2 text-[11px] leading-4 whitespace-nowrap",
              !labels.phone.has(index) && "max-md:hidden",
            )}
            data-x-label=""
            key={index}
            style={{ left: `${xPercent(pointX(index, count, kind))}%` }}
          >
            {categories[index]}
          </span>
        ))}
      </div>
    </div>
  );
}

function YAxis({
  format,
  max,
  ticks,
}: Readonly<{
  format: (value: number) => string;
  max: number;
  ticks: readonly number[];
}>) {
  const texts = ticks.map(format);
  return (
    <div
      aria-hidden="true"
      className="text-chart-axis relative min-h-0 text-[11px] leading-none tabular-nums"
      data-y-axis=""
    >
      {/* Invisible copies size the column to the widest tick. */}
      <div className="invisible h-0 overflow-hidden">
        {texts.map((text, index) => (
          <div className="whitespace-nowrap" key={index}>
            {text}
          </div>
        ))}
      </div>
      {ticks.map((tick, index) => (
        <span
          className="absolute right-0 -translate-y-1/2 whitespace-nowrap"
          data-y-tick=""
          key={tick}
          style={{ top: `${yPercent(tick, max)}%` }}
        >
          {texts[index]}
        </span>
      ))}
    </div>
  );
}

function SelectedBand({
  count,
  index,
  kind,
}: Readonly<{ count: number; index: number; kind: AdminChartKind }>) {
  const band = categoryBand(index, count, kind);
  return (
    <rect
      data-selected-band=""
      fill={chartColors.area}
      height={CHART_HEIGHT}
      width={band.width}
      x={band.x}
      y={0}
    />
  );
}

function Lines({
  area,
  max,
  series,
}: Readonly<{
  area: boolean;
  max: number;
  series: readonly AdminChartSeries[];
}>) {
  return (
    <>
      {area
        ? series.map(({ label, series: colour, values }) => (
            <path
              d={areaPath(values, max)}
              data-area=""
              fill={chartSeriesColor(colour)}
              fillOpacity={0.12}
              key={`${label}-area`}
            />
          ))
        : null}
      {series.map(({ label, series: colour, values }) => (
        <path
          d={linePath(values, max)}
          data-line=""
          fill="none"
          key={label}
          stroke={chartSeriesColor(colour)}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.5}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </>
  );
}

function Bars({
  count,
  max,
  series,
}: Readonly<{
  count: number;
  max: number;
  series: readonly AdminChartSeries[];
}>) {
  const bars = groupedBars(
    series.map(({ values }) => values),
    count,
    max,
  );
  return (
    <>
      {bars.map((bar) => (
        <rect
          data-bar=""
          fill={chartSeriesColor(series[bar.series]?.series ?? 1)}
          height={bar.height}
          key={`${bar.category}-${bar.series}`}
          width={bar.width}
          x={bar.x}
          y={bar.y}
        />
      ))}
    </>
  );
}

/** Round point markers in HTML, so they stay circular in a stretched plot. */
function PointMarkers({
  count,
  index,
  kind,
  max,
  series,
}: Readonly<{
  count: number;
  index: number;
  kind: AdminChartKind;
  max: number;
  series: readonly AdminChartSeries[];
}>) {
  const left = xPercent(pointX(index, count, kind));
  return (
    <>
      {series.map(({ label, series: colour, values }) => {
        const value = values[index];
        if (value === null || value === undefined) return null;
        return (
          <span
            aria-hidden="true"
            className="border-surface pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
            data-point-marker=""
            key={label}
            style={{
              backgroundColor: chartSeriesColor(colour),
              left: `${left}%`,
              top: `${yPercent(value, max)}%`,
            }}
          />
        );
      })}
    </>
  );
}

/**
 * One hit area per period, or, with `onSelectSeries` on a bar chart, one per
 * series in each period. With a handler they are buttons in a single tab
 * stop (roving `tabIndex`; arrows, Home and End move between them, Enter or
 * Space activates). Period buttons toggle the selection; series buttons
 * report one intent. Otherwise the areas only show the tooltip.
 */
function HitAreas({
  categories,
  formatValue,
  kind,
  onHover,
  selectedIndex,
  selection,
  series,
  valueText,
}: Readonly<{
  categories: readonly string[];
  formatValue: (value: number) => string;
  kind: AdminChartKind;
  onHover: (index: number | null) => void;
  selectedIndex: number;
  selection?: AdminChartSelection;
  series: readonly AdminChartSeries[];
  valueText: (index: number) => string;
}>) {
  const id = useId();
  const statusId = `${id}-status`;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const onSelect = selection?.onSelect;
  const onSelectSeries =
    kind === "bars" && series.length > 0
      ? selection?.onSelectSeries
      : undefined;
  const count = categories.length;

  const band = (index: number) => {
    const area = categoryBand(index, count, kind);
    return {
      left: `${xPercent(area.x)}%`,
      width: `${xPercent(area.width)}%`,
    };
  };

  if ((!onSelect && !onSelectSeries) || !selection) {
    return (
      <div aria-hidden="true" className="absolute inset-0">
        {categories.map((category, index) => (
          <div
            className="absolute inset-y-0"
            key={category}
            onPointerEnter={() => onHover(index)}
            style={band(index)}
          />
        ))}
      </div>
    );
  }

  type Target = Readonly<{
    key: string;
    category: number;
    label: string;
    pressed?: boolean;
    style: Readonly<{ left: string; width: string }>;
    activate: () => void;
  }>;

  const targets: Target[] = onSelectSeries
    ? categories.flatMap((category, index) => {
        const area = categoryBand(index, count, kind);
        const width = area.width / series.length;
        return series.map((item, seriesIndex): Target => {
          const value = item.values[index];
          return {
            activate: () => onSelectSeries(category, item.label, index),
            category: index,
            key: `${category}-${item.label}`,
            label: `${category}, ${item.label}: ${value === null || value === undefined ? "not reported" : formatValue(value)}`,
            style: {
              left: `${xPercent(area.x + seriesIndex * width)}%`,
              width: `${xPercent(width)}%`,
            },
          };
        });
      })
    : categories.map((category, index): Target => {
        const pressed = index === selectedIndex;
        return {
          activate: () => onSelect?.(pressed ? null : category, index),
          category: index,
          key: category,
          label: `${category}: ${valueText(index)}`,
          pressed,
          style: band(index),
        };
      });

  const total = targets.length;
  const initial = !onSelectSeries && selectedIndex >= 0 ? selectedIndex : 0;
  const tabIndex = focusIndex ?? initial;

  function move(event: KeyboardEvent, current: number) {
    const next = {
      ArrowDown: current + 1,
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      ArrowUp: current - 1,
      End: total - 1,
      Home: 0,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = Math.min(total - 1, Math.max(0, next));
    setFocusIndex(target);
    buttons.current[target]?.focus();
  }

  const selected =
    !onSelectSeries && selectedIndex >= 0
      ? categories[selectedIndex]
      : undefined;
  return (
    <>
      <div
        aria-describedby={statusId}
        aria-label={selection.label}
        className="absolute inset-0"
        data-chart-selection=""
        role="group"
      >
        {targets.map((target, index) => (
          <button
            aria-label={target.label}
            aria-pressed={onSelectSeries ? undefined : target.pressed}
            className="focus-visible:outline-focus absolute inset-y-0 cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2"
            data-chart-target={target.key}
            key={target.key}
            onBlur={() => onHover(null)}
            onClick={target.activate}
            onFocus={() => {
              setFocusIndex(index);
              onHover(target.category);
            }}
            onKeyDown={(event) => move(event, index)}
            onPointerEnter={() => onHover(target.category)}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            style={target.style}
            tabIndex={index === tabIndex ? 0 : -1}
            type="button"
          />
        ))}
      </div>
      <p aria-live="polite" className="sr-only" id={statusId}>
        {onSelectSeries
          ? "Choose a bar to list its records."
          : selected
            ? `Selected: ${selected}. Press it again to clear.`
            : "No period selected. Choose one to list its records."}
      </p>
    </>
  );
}

/** Legend whose entries select one series across the whole chart. */
function SelectableLegend({
  items,
  onSelect,
}: Readonly<{
  items: readonly AdminChartSeries[];
  onSelect: (series: string) => void;
}>) {
  return (
    <ul className="text-small text-fg-muted flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <li key={item.label}>
          <button
            className="hover:text-fg focus-visible:outline-focus inline-flex cursor-pointer items-center gap-1.5 rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            data-legend-select={item.label}
            onClick={() => onSelect(item.label)}
            type="button"
          >
            <span
              aria-hidden="true"
              className="size-2.5 rounded-[3px]"
              style={{ backgroundColor: chartSeriesColor(item.series) }}
            />
            {item.label}
            <span className="sr-only"> — list every record in the period</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function ChartTooltip({
  category,
  formatValue,
  index,
  left,
  series,
}: Readonly<{
  category: string;
  formatValue: (value: number) => string;
  index: number;
  left: number;
  series: readonly AdminChartSeries[];
}>) {
  const shift =
    left < 15
      ? "translate-x-0"
      : left > 85
        ? "-translate-x-full"
        : "-translate-x-1/2";
  return (
    <div
      aria-hidden="true"
      className={cn(
        "border-border bg-surface text-caption z-popover pointer-events-none absolute top-0 rounded-md border px-2.5 py-1.5 font-normal whitespace-nowrap shadow-lg",
        shift,
      )}
      data-chart-tooltip=""
      style={{ left: `${left}%` }}
    >
      <p className="text-fg font-medium">{category}</p>
      {series.map(({ label, series: colour, values }) => {
        const value = values[index];
        return (
          <p className="text-fg-muted flex items-center gap-1.5" key={label}>
            <span
              aria-hidden="true"
              className="size-2 rounded-[2px]"
              style={{ backgroundColor: chartSeriesColor(colour) }}
            />
            {label}:{" "}
            <span className="text-fg tabular-nums">
              {value === null || value === undefined
                ? "Not reported"
                : formatValue(value)}
            </span>
          </p>
        );
      })}
    </div>
  );
}

/** Visually hidden table with every plotted value ("Not reported" gaps). */
function ChartDataTable({
  categories,
  formatValue,
  series,
  title,
}: Readonly<{
  categories: readonly string[];
  formatValue: (value: number) => string;
  series: readonly AdminChartSeries[];
  title: string;
}>) {
  return (
    <table className="sr-only">
      <caption>{title} data</caption>
      <thead>
        <tr>
          <th scope="col">Period</th>
          {series.map(({ label }) => (
            <th key={label} scope="col">
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {categories.map((category, index) => (
          <tr key={category}>
            <th scope="row">{category}</th>
            {series.map(({ label, values }) => {
              const value = values[index];
              return (
                <td key={label}>
                  {value === null || value === undefined
                    ? "Not reported"
                    : formatValue(value)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

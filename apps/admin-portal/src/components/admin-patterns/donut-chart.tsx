import {
  ChartFrame,
  chartSeriesColor,
  type ChartSeries,
} from "@template/dashboard-ui/charts";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@template/ui-core";
import Link from "next/link";
import type { ReactNode } from "react";

/*
 * Distribution donut (reference "By status"): a ring of proportional
 * segments with an optional centre figure and a legend listing every
 * segment's value and share. Segment values come from the source; a zero
 * segment stays in the legend but draws nothing, and a zero total is the
 * empty state, never an invented split.
 */

export type AdminDonutSegment = Readonly<{
  label: string;
  value: number;
  series: ChartSeries;
  /**
   * A theme-aware CSS colour that replaces the series colour, for segments
   * with a semantic meaning (for example `var(--color-success)` for Active).
   */
  color?: string;
  /** Drill-down to the records behind the segment (legend link). */
  href?: string;
  /** Accessible destination, for example "failed payment transactions". */
  hrefLabel?: string;
  /**
   * In-page drill-down (for example a records dialog): the legend entry
   * becomes a button and the ring segment a pointer shortcut to it.
   * Takes precedence over `href`.
   */
  onSelect?: () => void;
  /** Accessible purpose of `onSelect`, for example "list active subscriptions". */
  selectLabel?: string;
  /**
   * The segment's share as reported by the source ("42.5%"). When omitted
   * the legend shows the share of the ring's total.
   */
  share?: string;
}>;

export type AdminDonutData =
  | Readonly<{
      state: "ready";
      segments: readonly AdminDonutSegment[];
      /** Text alternative: what the ring shows and its key takeaway. */
      summary: string;
    }>
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "unavailable"; reason: string }>
  | Readonly<{ state: "error"; message: string }>;

const RADIUS = 48;
const STROKE = 16;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const percent = new Intl.NumberFormat("en-GB", {
  maximumFractionDigits: 1,
  style: "percent",
});
const grouped = new Intl.NumberFormat("en-GB");

export type DonutArc = Readonly<{
  label: string;
  dash: number;
  offset: number;
  share: number;
}>;

/** Arc lengths and offsets around the ring; zero-value segments are skipped. */
export function donutArcs(segments: readonly AdminDonutSegment[]): DonutArc[] {
  const total = segments.reduce(
    (sum, item) => sum + Math.max(0, item.value),
    0,
  );
  if (total <= 0) return [];
  let offset = 0;
  return segments.flatMap((segment) => {
    const share = Math.max(0, segment.value) / total;
    if (share === 0) return [];
    const arc = {
      dash: share * CIRCUMFERENCE,
      label: segment.label,
      offset,
      share,
    };
    offset += arc.dash;
    return [arc];
  });
}

export function AdminDonutChart({
  actions,
  centerLabel,
  data,
  description,
  emptyMessage = "Nothing to show for this period.",
  formatValue = (value) => grouped.format(value),
  onRetry,
  title,
}: Readonly<{
  actions?: ReactNode;
  /** Caption under the centre total, for example "payments". */
  centerLabel?: string;
  data: AdminDonutData;
  description?: ReactNode;
  emptyMessage?: string;
  formatValue?: (value: number) => string;
  onRetry?: () => void;
  title: string;
}>) {
  const total =
    data.state === "ready"
      ? data.segments.reduce((sum, item) => sum + Math.max(0, item.value), 0)
      : 0;

  if (data.state !== "ready" || total <= 0) {
    return (
      <ChartFrame
        actions={actions}
        description={description}
        emptyMessage={data.state === "unavailable" ? data.reason : emptyMessage}
        errorMessage={data.state === "error" ? data.message : undefined}
        onRetry={onRetry}
        state={
          data.state === "ready" || data.state === "unavailable"
            ? "empty"
            : data.state
        }
        summary={`${title}: ${data.state === "ready" ? emptyMessage : data.state}`}
        title={title}
      />
    );
  }

  const arcs = donutArcs(data.segments);
  return (
    <Card data-donut={title}>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle as="h3">{title}</CardTitle>
          {description ? (
            <CardDescription>{description}</CardDescription>
          ) : null}
        </div>
        {actions}
      </CardHeader>
      <CardContent>
        <figure className="m-0 flex flex-col gap-5">
          <figcaption className="sr-only">{data.summary}</figcaption>
          <div className="relative size-40 self-start">
            <svg
              aria-hidden="true"
              className="size-full -rotate-90"
              focusable="false"
              viewBox="0 0 120 120"
            >
              <circle
                cx={60}
                cy={60}
                fill="none"
                r={RADIUS}
                stroke="var(--color-grid)"
                strokeWidth={STROKE}
              />
              {arcs.map((arc) => {
                const segment = data.segments.find(
                  (item) => item.label === arc.label,
                );
                return (
                  <circle
                    className={
                      segment?.onSelect
                        ? "cursor-pointer transition-opacity hover:opacity-80"
                        : undefined
                    }
                    cx={60}
                    cy={60}
                    data-donut-segment={arc.label}
                    fill="none"
                    key={arc.label}
                    onClick={segment?.onSelect}
                    r={RADIUS}
                    stroke={
                      segment?.color ?? chartSeriesColor(segment?.series ?? 1)
                    }
                    strokeDasharray={`${arc.dash} ${CIRCUMFERENCE - arc.dash}`}
                    strokeDashoffset={-arc.offset}
                    strokeWidth={STROKE}
                  />
                );
              })}
            </svg>
            <div
              aria-hidden="true"
              className="absolute inset-0 grid place-content-center text-center"
            >
              <span className="text-fg text-xl leading-tight font-semibold tabular-nums">
                {formatValue(total)}
              </span>
              {centerLabel ? (
                <span className="text-caption text-fg-subtle font-normal">
                  {centerLabel}
                </span>
              ) : null}
            </div>
          </div>
          <ul className="text-small text-fg-muted flex flex-col gap-2">
            {data.segments.map((segment) => (
              <li className="flex items-center gap-2" key={segment.label}>
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-[3px]"
                  style={{
                    backgroundColor:
                      segment.color ?? chartSeriesColor(segment.series),
                  }}
                />
                {segment.onSelect ? (
                  <button
                    className="text-brand-ink focus-visible:outline-focus cursor-pointer rounded-sm text-left hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                    data-donut-select={segment.label}
                    onClick={segment.onSelect}
                    type="button"
                  >
                    {segment.label} · {formatValue(segment.value)}
                    <span className="sr-only">
                      {` — ${segment.selectLabel ?? "list records"}`}
                    </span>
                  </button>
                ) : segment.href ? (
                  <Link
                    className="text-brand-ink hover:underline focus-visible:underline"
                    href={segment.href}
                  >
                    {segment.label} · {formatValue(segment.value)}
                    <span className="sr-only">
                      {` — view ${segment.hrefLabel ?? "records"}`}
                    </span>
                  </Link>
                ) : (
                  <span>
                    {segment.label} · {formatValue(segment.value)}
                  </span>
                )}
                <span className="text-fg-subtle ml-auto tabular-nums">
                  {segment.share ??
                    percent.format(Math.max(0, segment.value) / total)}
                </span>
              </li>
            ))}
          </ul>
        </figure>
      </CardContent>
    </Card>
  );
}

/*
 * Pure geometry for the admin SVG charts. Values are plotted in a fixed
 * `CHART_WIDTH` × `CHART_HEIGHT` viewBox that the plot area stretches;
 * text (axis ticks, labels, tooltips) is HTML positioned by percentage, so
 * it never distorts. `null` marks a missing point (a gap, never zero).
 */

export const CHART_WIDTH = 600;
export const CHART_HEIGHT = 240;
const TOP_PADDING = 8;

export type ChartValue = number | null;

const NICE_STEPS = [1, 2, 2.5, 5, 10] as const;

/** Largest plotted value rounded up to 1, 2, 2.5 or 5 × 10ⁿ (at least 1). */
export function chartScaleMax(
  series: readonly (readonly ChartValue[])[],
): number {
  const max = dataMax(series);
  if (max <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  for (const step of NICE_STEPS) {
    if (max <= step * magnitude) return step * magnitude;
  }
  return 10 * magnitude;
}

function dataMax(series: readonly (readonly ChartValue[])[]): number {
  return Math.max(
    0,
    ...series.flat().filter((value): value is number => value !== null),
  );
}

/**
 * Y-axis ticks from 0 to the first nice value at or above the data maximum,
 * in four or five even steps of 1, 2, 2.5 or 5 × 10ⁿ. `integer` keeps steps
 * whole (counts never show 0.5 users). The last tick is the scale maximum.
 */
export function niceTicks(
  series: readonly (readonly ChartValue[])[],
  { integer = false }: Readonly<{ integer?: boolean }> = {},
): number[] {
  const max = dataMax(series);
  if (max <= 0) return integer ? [0, 1, 2, 3, 4] : [0, 0.25, 0.5, 0.75, 1];
  const rough = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  let step = 10 * magnitude;
  for (const candidate of NICE_STEPS) {
    const value = candidate * magnitude;
    if (integer && !Number.isInteger(value)) continue;
    if (value >= rough) {
      step = value;
      break;
    }
  }
  if (integer) step = Math.max(1, step);
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, index) => round(index * step));
}

/** Y coordinate of `value` on a scale from 0 to `max`. */
export function yFor(value: number, max: number): number {
  const usable = CHART_HEIGHT - TOP_PADDING;
  return CHART_HEIGHT - (Math.max(0, value) / max) * usable;
}

/** Percentage from the top of the plot for `value` (HTML tick labels). */
export function yPercent(value: number, max: number): number {
  return round((yFor(value, max) / CHART_HEIGHT) * 100);
}

export type ChartKind = "line" | "area" | "bars";

/** Horizontal centre of category `index` (line points or bar groups). */
export function pointX(
  index: number,
  categoryCount: number,
  kind: ChartKind,
): number {
  if (kind === "bars") {
    return round(((index + 0.5) * CHART_WIDTH) / Math.max(categoryCount, 1));
  }
  return categoryCount > 1
    ? round((index * CHART_WIDTH) / (categoryCount - 1))
    : CHART_WIDTH / 2;
}

/**
 * SVG path for a line through `values`, restarting after each missing point
 * so gaps stay visible. Returns "" when nothing can be drawn.
 */
export function linePath(values: readonly ChartValue[], max: number): string {
  return segments(values)
    .map((segment) =>
      segment
        .map(
          ({ index, value }, position) =>
            `${position === 0 ? "M" : "L"}${pointX(index, values.length, "line")} ${round(yFor(value, max))}`,
        )
        .join(" "),
    )
    .join(" ");
}

/**
 * Filled area under each continuous run of points (closed at the baseline);
 * gaps stay open. A single isolated point has no area.
 */
export function areaPath(values: readonly ChartValue[], max: number): string {
  return segments(values)
    .filter((segment) => segment.length > 1)
    .map((segment) => {
      const first = pointX(segment[0]!.index, values.length, "line");
      const last = pointX(segment.at(-1)!.index, values.length, "line");
      const top = segment
        .map(
          ({ index, value }) =>
            `L${pointX(index, values.length, "line")} ${round(yFor(value, max))}`,
        )
        .join(" ");
      return `M${first} ${CHART_HEIGHT} ${top} L${last} ${CHART_HEIGHT} Z`;
    })
    .join(" ");
}

function segments(
  values: readonly ChartValue[],
): { index: number; value: number }[][] {
  const runs: { index: number; value: number }[][] = [];
  let current: { index: number; value: number }[] = [];
  values.forEach((value, index) => {
    if (value === null) {
      if (current.length > 0) runs.push(current);
      current = [];
      return;
    }
    current.push({ index, value });
  });
  if (current.length > 0) runs.push(current);
  return runs;
}

export type ChartBar = Readonly<{
  category: number;
  height: number;
  series: number;
  width: number;
  x: number;
  y: number;
}>;

/**
 * Grouped bars: one group per category, one bar per series, side by side
 * with a 30% gap between groups (reference successful/failed volume).
 * Missing values draw nothing; zero draws nothing above the baseline.
 */
export function groupedBars(
  series: readonly (readonly ChartValue[])[],
  categoryCount: number,
  max: number,
): ChartBar[] {
  if (categoryCount === 0 || series.length === 0) return [];
  const groupWidth = CHART_WIDTH / categoryCount;
  const gap = groupWidth * 0.3;
  const barWidth = (groupWidth - gap) / series.length;
  const bars: ChartBar[] = [];
  for (let category = 0; category < categoryCount; category += 1) {
    series.forEach((values, seriesIndex) => {
      const value = values[category];
      if (value === null || value === undefined) return;
      const y = yFor(value, max);
      bars.push({
        category,
        height: round(CHART_HEIGHT - y),
        series: seriesIndex,
        width: round(barWidth),
        x: round(category * groupWidth + gap / 2 + seriesIndex * barWidth),
        y: round(y),
      });
    });
  }
  return bars;
}

/**
 * Horizontal extent of one category, for hit areas and the selected-period
 * highlight. Bars use the category's group; a line uses an equal-width band
 * centred on the point and clipped to the plot.
 */
export function categoryBand(
  index: number,
  categoryCount: number,
  kind: ChartKind,
): Readonly<{ x: number; width: number }> {
  const width = CHART_WIDTH / Math.max(categoryCount, 1);
  if (kind === "bars") {
    return { width: round(width), x: round(index * width) };
  }
  const centre = pointX(index, categoryCount, kind);
  const start = Math.max(0, centre - width / 2);
  const end = Math.min(CHART_WIDTH, centre + width / 2);
  return { width: round(end - start), x: round(start) };
}

/**
 * Which category labels the x axis shows: at most `maxLabels`, evenly
 * spaced from the first, so dense series never overlap. `phone` is the
 * subset kept on narrow plots (every other shown label).
 */
export function xLabelIndexes(
  categoryCount: number,
  maxLabels: number,
): Readonly<{ all: number[]; phone: Set<number> }> {
  if (categoryCount <= 0) return { all: [], phone: new Set() };
  const step = Math.max(1, Math.ceil(categoryCount / Math.max(maxLabels, 1)));
  const all: number[] = [];
  for (let index = 0; index < categoryCount; index += step) all.push(index);
  const phone = new Set(all.filter((_, position) => position % 2 === 0));
  return { all, phone };
}

/** Percentage of the plot width for an x coordinate. */
export function xPercent(x: number): number {
  return round((x / CHART_WIDTH) * 100);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

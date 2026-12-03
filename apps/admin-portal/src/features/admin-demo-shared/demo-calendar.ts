import {
  resolveUtcRange,
  type AdminRangePreset,
  type UtcDateRange,
} from "@/components/admin-patterns";

/*
 * Deterministic reporting window for admin sample data. Every demo page
 * reports the same fixed UTC window ending on `DEMO_REPORTING_END`, and the
 * range chip always states those exact dates, so sample figures are never
 * presented as the current period. Values come from a seeded hash, never
 * `Math.random()` or the clock, so renders and tests are stable.
 */

/** Last UTC day covered by every sample dataset. */
export const DEMO_REPORTING_END = "2026-11-30";
const DAY_MS = 86_400_000;

/** The preset's inclusive UTC days ending on `DEMO_REPORTING_END`. */
export function demoRange(preset: AdminRangePreset): UtcDateRange {
  return resolveUtcRange(preset, new Date(`${DEMO_REPORTING_END}T00:00:00Z`));
}

/** Every ISO day of `range`, oldest first. */
export function demoDays(range: UtcDateRange): string[] {
  const start = Date.parse(`${range.start}T00:00:00Z`);
  const end = Date.parse(`${range.end}T00:00:00Z`);
  const days: string[] = [];
  for (let at = start; at <= end; at += DAY_MS) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}

/** ISO day `offset` days before `DEMO_REPORTING_END` (0 = the end day). */
export function demoDay(offset: number): string {
  const end = Date.parse(`${DEMO_REPORTING_END}T00:00:00Z`);
  return new Date(end - offset * DAY_MS).toISOString().slice(0, 10);
}

/** UTC timestamp `offset` days before the window end, at `time` (HH:MM). */
export function demoTimestamp(offset: number, time = "09:00"): string {
  return `${demoDay(offset)}T${time}:00Z`;
}

const dayLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const monthLabel = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  timeZone: "UTC",
});

export type DemoBucketSize = "day" | "week" | "month";

export type DemoBucket = Readonly<{
  label: string;
  days: readonly string[];
}>;

/**
 * Groups `days` into consecutive buckets: single days, 7-day weeks (from
 * the first day; a final short week is kept) or calendar months.
 */
export function demoBuckets(
  days: readonly string[],
  size: DemoBucketSize,
): DemoBucket[] {
  const label = (day: string) => dayLabel.format(new Date(`${day}T00:00:00Z`));
  if (size === "day") {
    return days.map((day) => ({ days: [day], label: label(day) }));
  }
  if (size === "week") {
    const buckets: DemoBucket[] = [];
    for (let index = 0; index < days.length; index += 7) {
      const week = days.slice(index, index + 7);
      buckets.push({ days: week, label: label(week[0]!) });
    }
    return buckets;
  }
  const months = new Map<string, string[]>();
  for (const day of days) {
    const key = day.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), day]);
  }
  return [...months.values()].map((monthDays) => ({
    days: monthDays,
    label: monthLabel.format(new Date(`${monthDays[0]}T00:00:00Z`)),
  }));
}

/** Stable 32-bit hash of a string (FNV-1a). */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

/** Deterministic noise in [0, 1) for a series key and an ISO day. */
export function demoNoise(key: string, day: string): number {
  return hash(`${key}:${day}`) / 0x1_0000_0000;
}

/**
 * Deterministic daily value: `base` with a gentle upward drift across the
 * window, a weekly rhythm and ±`spread` seeded noise. Whole numbers.
 */
export function demoDailyValue(
  key: string,
  day: string,
  base: number,
  spread = 0.15,
): number {
  const end = Date.parse(`${DEMO_REPORTING_END}T00:00:00Z`);
  const age = (end - Date.parse(`${day}T00:00:00Z`)) / DAY_MS;
  const drift = 1 - Math.min(age, 120) * 0.0015;
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const rhythm = weekday === 0 || weekday === 6 ? 0.86 : 1.04;
  const noise = 1 + (demoNoise(key, day) * 2 - 1) * spread;
  return Math.max(0, Math.round(base * drift * rhythm * noise));
}

/** Sum of `value(day)` over a bucket's days. */
export function sumDays(
  days: readonly string[],
  value: (day: string) => number,
): number {
  return days.reduce((total, day) => total + value(day), 0);
}

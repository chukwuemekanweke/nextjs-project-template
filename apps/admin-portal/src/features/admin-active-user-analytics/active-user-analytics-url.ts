import {
  isValidUtcDateRange,
  parseAdminRangePreset,
  resolveUtcRange,
  type UtcDateRange,
} from "@/components/admin-patterns";
import type { ActiveUserAnalyticsFilters } from "./active-user-analytics-model";

export type ActiveUserUrlState = Readonly<{
  filters: ActiveUserAnalyticsFilters;
  cursor?: string;
}>;

type SearchParamsReader = Readonly<{
  get(name: string): string | null;
}>;

export function readActiveUserUrlState(
  params: SearchParamsReader,
  now = new Date(),
): ActiveUserUrlState {
  const candidate = {
    end: params.get("to") ?? "",
    start: params.get("from") ?? "",
  };
  const requestedRange = params.get("range");
  const range =
    requestedRange === "custom" && isValidUtcDateRange(candidate)
      ? "custom"
      : (parseAdminRangePreset(requestedRange) ?? "30d");
  const fallback = resolveUtcRange("30d", now);
  const customRange = isValidUtcDateRange(candidate) ? candidate : fallback;
  const reportingRange = selectedActiveUserRange({ customRange, range }, now);
  const requestedDate = params.get("selectedDate");
  const selectedDate = isDateWithinRange(requestedDate, reportingRange)
    ? requestedDate
    : reportingRange.end;

  return {
    filters: { customRange, range, selectedDate },
    cursor: params.get("cursor") || undefined,
  };
}

export function serializeActiveUserUrlState(
  filters: ActiveUserAnalyticsFilters,
  cursor?: string,
  now = new Date(),
): string {
  const params = new URLSearchParams();
  params.set("range", filters.range);
  if (filters.range === "custom") {
    params.set("from", filters.customRange.start);
    params.set("to", filters.customRange.end);
  }
  const reportingRange = selectedActiveUserRange(filters, now);
  params.set(
    "selectedDate",
    isDateWithinRange(filters.selectedDate, reportingRange)
      ? filters.selectedDate
      : reportingRange.end,
  );
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

export function selectedActiveUserRange(
  filters: Pick<ActiveUserAnalyticsFilters, "customRange" | "range">,
  now = new Date(),
): UtcDateRange {
  return filters.range === "custom"
    ? filters.customRange
    : resolveUtcRange(filters.range, now);
}

function isDateWithinRange(
  value: string | null,
  range: UtcDateRange,
): value is string {
  return (
    value !== null &&
    isValidUtcDateRange({ end: value, start: value }) &&
    value >= range.start &&
    value <= range.end
  );
}

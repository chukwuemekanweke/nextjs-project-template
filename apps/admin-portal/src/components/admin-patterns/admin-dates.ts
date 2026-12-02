/*
 * Admin date presentation. Every admin figure is shown in UTC and labelled
 * as such (see `utc-range.ts`).
 *
 * Two kinds of value are kept apart:
 * - Timestamps (absolute instants) must carry a time zone: "Z" or an
 *   explicit offset. A zone-less value such as "2026-11-25T10:32:00" is
 *   rejected rather than read in the runtime's local zone and then
 *   mislabelled as UTC.
 * - Calendar dates ("2026-12-14") are domain dates, formatted as written
 *   with no time-zone conversion.
 * Missing or invalid values return `undefined`; callers render
 * `AdminNotAvailable`, never the current time.
 */

const TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/i;
const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const utcTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  timeZone: "UTC",
});

const utcDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
  year: "numeric",
});

/** Epoch milliseconds of a zone-qualified ISO 8601 timestamp, if valid. */
export function parseAdminTimestamp(
  value: string | null | undefined,
): number | undefined {
  if (!value || !TIMESTAMP_PATTERN.test(value)) {
    return undefined;
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

/** Epoch milliseconds of a real calendar date ("2026-02-30" is invalid). */
function parseCalendarDate(value: string): number | undefined {
  const match = CALENDAR_DATE_PATTERN.exec(value);
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const epoch = Date.UTC(year, month - 1, day);
  const date = new Date(epoch);
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return undefined;
  }
  return epoch;
}

/**
 * "25 Nov 2026 · 10:32 UTC" (reference detail format) for a zone-qualified
 * timestamp. `zone: false` drops the visible "UTC" for tables whose
 * heading or reporting range already states it (`AdminDateTime` then keeps
 * it for assistive technology).
 */
export function formatAdminDateTime(
  value: string | null | undefined,
  { zone = true }: Readonly<{ zone?: boolean }> = {},
): string | undefined {
  const timestamp = parseAdminTimestamp(value);
  if (timestamp === undefined) {
    return undefined;
  }
  const date = utcDate.format(timestamp);
  const time = utcTime.format(timestamp);
  return `${date} · ${time}${zone ? " UTC" : ""}`;
}

const utcDayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/**
 * "25 Nov 10:32" (reference table cells): no year or zone, so dense list
 * columns stay on one line. Pair it with the full form for assistive
 * technology (`AdminDateTime short` does).
 */
export function formatAdminShortDateTime(
  value: string | null | undefined,
): string | undefined {
  const timestamp = parseAdminTimestamp(value);
  return timestamp === undefined
    ? undefined
    : `${utcDayMonth.format(timestamp)} ${utcTime.format(timestamp)}`;
}

/** "10:32" (UTC) for a zone-qualified timestamp, within a known UTC day. */
export function formatAdminTime(
  value: string | null | undefined,
): string | undefined {
  const timestamp = parseAdminTimestamp(value);
  return timestamp === undefined ? undefined : utcTime.format(timestamp);
}

/**
 * "14 Dec 2026". A calendar date is shown as written; a zone-qualified
 * timestamp is shown as its UTC date.
 */
export function formatAdminDate(
  value: string | null | undefined,
): string | undefined {
  if (!value) {
    return undefined;
  }
  const epoch = parseCalendarDate(value) ?? parseAdminTimestamp(value);
  return epoch === undefined ? undefined : utcDate.format(epoch);
}

import type { ReactNode } from "react";
import {
  formatAdminDate,
  formatAdminDateTime,
  formatAdminTime,
} from "./admin-dates";

/*
 * Small value presentations shared by admin list and detail screens, so
 * missing values, dates and unavailable actions read the same everywhere.
 */

/** Default explanation beside an action without a wired handler. */
export const ADMIN_ACTION_UNAVAILABLE = "This action is not available yet.";

/** Default explanation beside filters without a live data source. */
export const ADMIN_FILTERS_UNAVAILABLE = "Filtering is not available yet.";

/** A dash for sighted users, "Not available" for assistive technology. */
export function AdminNotAvailable() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Not available</span>
    </>
  );
}

/**
 * A source date as `<time>` in UTC, or `AdminNotAvailable` when missing,
 * invalid or (for timestamps) not zone-qualified. `dateOnly` shows only
 * the date; calendar dates ("2026-12-14") are always shown as written.
 */
export function AdminDateTime({
  dateOnly = false,
  timeOnly = false,
  value,
  zone = "visible",
}: Readonly<{
  dateOnly?: boolean;
  /** "08:10" within a UTC day the surrounding heading names. */
  timeOnly?: boolean;
  value: string | null | undefined;
  /**
   * "hidden" omits the visible "UTC" where a table heading or reporting
   * range states it (reference tables); it is still announced.
   */
  zone?: "visible" | "hidden";
}>) {
  const formatted = dateOnly
    ? formatAdminDate(value)
    : timeOnly
      ? formatAdminTime(value)
      : formatAdminDateTime(value, { zone: zone === "visible" });
  if (!formatted || !value) {
    return <AdminNotAvailable />;
  }
  return (
    <time dateTime={value}>
      {formatted}
      {!dateOnly && (timeOnly || zone === "hidden") ? (
        <span className="sr-only"> UTC</span>
      ) : null}
    </time>
  );
}

/**
 * Visible explanation for a disabled action or filter. Link it from the
 * control with `aria-describedby={id}`.
 */
export function AdminUnavailableHint({
  children = ADMIN_ACTION_UNAVAILABLE,
  id,
}: Readonly<{ children?: ReactNode; id: string }>) {
  return (
    <p className="text-small text-fg-subtle" id={id}>
      {children}
    </p>
  );
}

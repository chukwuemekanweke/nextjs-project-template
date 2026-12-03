import type { AdminListPage } from "@/components/admin-patterns";

/*
 * Local paging and search over a sample dataset. Pages are slices of the
 * in-memory rows; no server cursor is fabricated.
 */

export const DEMO_PAGE_SIZE = 10;

/** `rows` sliced to a 1-based page; out-of-range pages clamp to the last. */
export function demoListPage<Row>(
  rows: readonly Row[],
  page: number,
  pageSize = DEMO_PAGE_SIZE,
): AdminListPage<Row> {
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(Math.max(1, Math.trunc(page) || 1), totalPages);
  return {
    page: current,
    pageSize,
    rows: rows.slice((current - 1) * pageSize, current * pageSize),
    state: "ready",
    totalItems: rows.length,
    totalPages,
  };
}

/** Case-insensitive match of `query` against any of `fields`. */
export function matchesDemoQuery(
  query: string,
  ...fields: readonly (string | null | undefined)[]
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => field?.toLowerCase().includes(needle));
}

/** A positive page number from a search parameter, defaulting to 1. */
export function parseDemoPage(value: string | null | undefined): number {
  const page = Number.parseInt(value ?? "", 10);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

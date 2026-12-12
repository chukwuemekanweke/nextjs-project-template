import { isApiError } from "@template/api-client";
import {
  forbiddenRequestDetails,
  readErrorMessage,
  type ForbiddenRequestDetails,
} from "./forbidden-details";

/*
 * Read states for admin screens. Only a real, wired read produces `ready`;
 * a region without a backend source is `unavailable` with its reason, never
 * an empty list, a zero or sample data.
 */

/** A backend 403 inside an admitted admin session. */
export type AdminForbiddenState = Readonly<{
  state: "forbidden";
  /** Only when the backend names the missing permission. */
  permission?: string;
  requestDetails?: ForbiddenRequestDetails;
}>;

/**
 * One independently loaded region of a screen (card, summary, table). A
 * `forbidden` section is a backend 403 for that region only: the rest of the
 * screen and the session are unaffected (`AdminSectionBody` renders it as
 * `AdminSectionForbidden`).
 */
export type AdminSection<T> =
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "error"; message?: string }>
  | AdminForbiddenState
  | Readonly<{ state: "unavailable"; reason: string }>
  | Readonly<{ state: "ready"; data: T }>;

/** A failed admin read: a backend 403, or any other failure as an error. */
export type AdminReadFailure =
  AdminForbiddenState | Readonly<{ state: "error"; message: string }>;

/**
 * Classifies a failed backend read for a section, list or detail. Only a 403
 * becomes `forbidden` (with the permission the endpoint requires, when the
 * caller knows it from the backend policy, and safe support details).
 * Everything else — 401 after the session transport gave up, 404 the caller
 * did not handle, 5xx, network and timeouts — is an `error` with the fixed
 * safe message for its class and the backend's support ids, never sample data
 * and never a sign-out.
 */
export function adminReadFailure(
  error: unknown,
  options: Readonly<{ fallback: string; permission?: string }>,
): AdminReadFailure {
  if (isApiError(error) && error.status === 403) {
    const requestDetails = forbiddenRequestDetails(error);
    return {
      ...(options.permission ? { permission: options.permission } : {}),
      ...(requestDetails ? { requestDetails } : {}),
      state: "forbidden",
    };
  }
  return { message: readErrorMessage(error, options.fallback), state: "error" };
}

/** A page of an admin list. */
export type AdminListPage<Row> = Readonly<{
  state: "ready";
  rows: readonly Row[];
  /** 1-based. */
  page: number;
  pageSize: number;
  totalPages: number;
  /** Omitted when the source does not count results. */
  totalItems?: number;
}>;

/** One page of a backend list navigated by opaque continuation cursors. */
export type AdminCursorListPage<Row> = Readonly<{
  state: "ready";
  pagination: "cursor";
  rows: readonly Row[];
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}>;

/** Read state of a paged admin list. */
export type AdminListState<Row> =
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "error"; message?: string }>
  | AdminForbiddenState
  | Readonly<{ state: "unavailable"; reason: string }>
  | AdminListPage<Row>
  | AdminCursorListPage<Row>;

/** Read state of one admin record. */
export type AdminDetailState<Item> =
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "error"; message?: string }>
  | AdminForbiddenState
  | Readonly<{ state: "notFound" }>
  | Readonly<{ state: "unavailable"; reason: string }>
  | Readonly<{ state: "ready"; record: Item }>;

/** A selectable value supplied by a source (roles, plans, tenants). */
export type AdminOption = Readonly<{ value: string; label: string }>;

/** Options that come from a backend read. */
export type AdminOptionsState =
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "error"; message?: string }>
  | Readonly<{ state: "unavailable"; reason: string }>
  | Readonly<{ state: "ready"; options: readonly AdminOption[] }>;

/** Whether a backend-owned operation may be requested right now. */
export type AdminActionAvailability =
  | Readonly<{ state: "available"; pending?: boolean }>
  | Readonly<{ state: "unavailable"; reason: string }>;

/** The options a control may offer; none unless the read is ready. */
export function readyAdminOptions(
  options: AdminOptionsState | undefined,
): readonly AdminOption[] {
  return options?.state === "ready" ? options.options : [];
}

/** Whether `value` is one of the ready options (selection validation). */
export function isAdminOptionAvailable(
  options: AdminOptionsState | undefined,
  value: string,
): boolean {
  return readyAdminOptions(options).some((option) => option.value === value);
}

/** Why a set of options cannot be chosen from, or `undefined` when it can. */
export function adminOptionsUnavailableText(
  options: AdminOptionsState | undefined,
  noun: string,
): string | undefined {
  if (!options) {
    return `${noun} are not available yet.`;
  }
  switch (options.state) {
    case "loading":
      return `Loading ${noun.toLowerCase()}…`;
    case "unavailable":
      return options.reason;
    case "error":
      return options.message ?? `${noun} could not be loaded.`;
    case "ready":
      return options.options.length === 0
        ? `No ${noun.toLowerCase()} to choose from.`
        : undefined;
  }
}

/**
 * True when a ready page has no rows but earlier pages may (for example
 * after records were removed). The list then offers a way back instead of
 * reading as "no results".
 */
export function isPageBeyondResults(page: AdminListPage<unknown>): boolean {
  return page.rows.length === 0 && page.page > 1;
}

export function isCursorBeyondResults(
  page: AdminCursorListPage<unknown>,
): boolean {
  return page.rows.length === 0 && page.hasPreviousPage;
}

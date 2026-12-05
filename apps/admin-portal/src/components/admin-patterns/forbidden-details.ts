import { isApiError } from "@template/api-client";

/*
 * Safe, non-secret details for the admin 403 view. Only an allow-listed
 * shape ever reaches the screen or the clipboard: status, path (no query or
 * fragment, which can carry personal data), the backend request id (the
 * problem's `correlationId`), the W3C trace id when one was reported, and a
 * UTC timestamp. Tokens, headers, backend messages and exception text are
 * never included.
 */

export type ForbiddenRequestDetails = Readonly<{
  path?: string;
  /** The backend request id (problem `correlationId`). */
  requestId?: string;
  /** The 32-hex W3C trace id, when the backend had an active trace. */
  traceId?: string;
  /** ISO 8601 timestamp of the denied request. */
  occurredAt?: string;
}>;

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:|-]{1,128}$/;
const TRACE_ID_PATTERN = /^[0-9a-f]{32}$/;
const PERMISSION_PATTERN = /^[a-z][a-z0-9_.:-]{0,99}$/i;

/** Drops anything that is not a plain path, request id or timestamp. */
export function sanitizeForbiddenDetails(
  details: ForbiddenRequestDetails,
): ForbiddenRequestDetails {
  const path = details.path?.split(/[?#]/, 1)[0]?.trim();
  const requestId = details.requestId?.trim();
  const traceId = details.traceId?.trim().toLowerCase();
  const occurredAt = details.occurredAt
    ? new Date(details.occurredAt)
    : undefined;
  return {
    ...(path && path.startsWith("/") && !path.startsWith("//")
      ? { path: path.slice(0, 200) }
      : {}),
    ...(requestId && REQUEST_ID_PATTERN.test(requestId) ? { requestId } : {}),
    ...(traceId && TRACE_ID_PATTERN.test(traceId) ? { traceId } : {}),
    ...(occurredAt && !Number.isNaN(occurredAt.getTime())
      ? { occurredAt: occurredAt.toISOString() }
      : {}),
  };
}

/** True when there is something worth copying for support. */
export function hasForbiddenDetails(details: ForbiddenRequestDetails): boolean {
  return Boolean(details.path || details.requestId || details.traceId);
}

/** Plain-text block for "Copy request details". */
export function formatForbiddenDetails(
  details: ForbiddenRequestDetails,
): string {
  const safe = sanitizeForbiddenDetails(details);
  return [
    "Status: 403 Forbidden",
    safe.path ? `Path: ${safe.path}` : null,
    safe.requestId ? `Request ID: ${safe.requestId}` : null,
    safe.traceId ? `Trace ID: ${safe.traceId}` : null,
    safe.occurredAt ? `Time (UTC): ${safe.occurredAt}` : null,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

/** A permission name fit to display, or undefined (never invented). */
export function safePermissionName(
  permission: string | undefined,
): string | undefined {
  const trimmed = permission?.trim();
  return trimmed && PERMISSION_PATTERN.test(trimmed) ? trimmed : undefined;
}

/**
 * For a caught backend error: the safe details when it is a 403, otherwise
 * null (render the ordinary error state instead).
 */
export function forbiddenDetailsFromError(
  error: unknown,
  context: Readonly<{ path?: string; occurredAt?: string }> = {},
): ForbiddenRequestDetails | null {
  if (!isApiError(error) || error.status !== 403) return null;
  return sanitizeForbiddenDetails({
    occurredAt: context.occurredAt,
    path: context.path,
    requestId: error.correlationId,
    traceId: error.traceId,
  });
}

/**
 * " Request ID: … Trace ID: …" from a failed call's safe support ids, or ""
 * (support-facing error copy; see the OKF `api-error-contract` concept).
 */
export function supportReference(error: unknown): string {
  if (!isApiError(error)) return "";
  const { requestId, traceId } = sanitizeForbiddenDetails({
    requestId: error.correlationId,
    traceId: error.traceId,
  });
  return [
    requestId ? ` Request ID: ${requestId}.` : "",
    traceId ? ` Trace ID: ${traceId}.` : "",
  ].join("");
}

/** A read error's fixed safe message plus its support ids. */
export function readErrorMessage(error: unknown, fallback: string): string {
  return isApiError(error)
    ? `${error.safeMessage}${supportReference(error)}`
    : fallback;
}

/** The safe support details of a 403, or `undefined` when there are none. */
export function forbiddenRequestDetails(
  error: unknown,
): ForbiddenRequestDetails | undefined {
  const details = forbiddenDetailsFromError(error);
  return details && hasForbiddenDetails(details) ? details : undefined;
}

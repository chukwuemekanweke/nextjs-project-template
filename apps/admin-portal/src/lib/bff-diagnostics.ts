import "server-only";

import { problemFromError } from "@template/api-client";
import { SESSION_INACTIVE_CODE } from "@template/api-client/browser";

/*
 * Structured diagnostics for failed BFF reads. The portal has no telemetry
 * pipeline yet (observability is future work, see docs/architecture), so a
 * failure is written as one JSON line to the server log, where the
 * container's log collection picks it up. Only the sanitized problem fields
 * are logged (`problemFromError` drops unsafe ids): never tokens, headers,
 * cookies, request or response bodies, or personal data.
 */

export type BffFailureCategory =
  | "forbidden"
  | "invalid_response"
  | "rejected"
  | "server_error"
  | "unavailable";

/**
 * Logs a failed backend read once per BFF request. Expected session
 * lifecycle answers (401, `403 session_inactive`) are not failures of the
 * read and are left to the session workflow.
 */
export function logBffReadFailure(operation: string, error: unknown): void {
  const { body } = problemFromError(error);
  if (body.status === 401 || body.code === SESSION_INACTIVE_CODE) return;

  console.warn(
    JSON.stringify({
      category: bffFailureCategory(body.status, body.code),
      code: body.code,
      correlationId: body.correlationId,
      event: "bff_read_failed",
      flowId: body.flowId,
      operation,
      status: body.status,
      traceId: body.traceId,
    }),
  );
}

function bffFailureCategory(status: number, code: string): BffFailureCategory {
  if (code === "invalid_response") return "invalid_response";
  if (code === "service_unavailable" || status === 503 || status === 504) {
    return "unavailable";
  }
  if (status >= 500) return "server_error";
  if (status === 403) return "forbidden";
  return "rejected";
}

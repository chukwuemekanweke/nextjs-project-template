import { isApiError } from "./api-error";
import { isValidFlowId } from "./flow-id";

/*
 * The RFC 9457 problem a portal BFF returns to its browser code. It mirrors
 * the backend contract (`code`, `correlationId`, `flowId`, optional
 * `traceId`, `errors` on `validation_failed`) so browser code can branch on
 * `code` and show support ids, whether the failure came from the backend or
 * from the BFF's own validation. Only allow-listed members are copied: a
 * backend `detail` is replaced with the fixed safe message, and nothing
 * else from the backend body is forwarded.
 */

export const PROBLEM_CONTENT_TYPE = "application/problem+json";

export type ApiProblemBody = {
  type?: string;
  title: string;
  status: number;
  detail?: string;
  code: string;
  correlationId?: string;
  flowId?: string;
  traceId?: string;
  errors?: Readonly<Record<string, ReadonlyArray<string>>>;
};

export type ApiProblem = Readonly<{
  body: ApiProblemBody;
  headers: Readonly<Record<string, string>>;
  status: number;
}>;

const GENERIC_CODES: Readonly<Record<number, string>> = {
  400: "bad_request",
  401: "authentication_required",
  403: "forbidden",
  404: "not_found",
  405: "method_not_allowed",
  406: "not_acceptable",
  409: "conflict",
  413: "payload_too_large",
  415: "unsupported_media_type",
  422: "unprocessable_entity",
  429: "rate_limited",
  500: "internal_error",
  503: "service_unavailable",
};

/** The backend's generic code for a status without a more specific reason. */
export function genericProblemCode(status: number): string {
  return (
    GENERIC_CODES[status] ?? (status >= 500 ? "server_error" : "client_error")
  );
}

const CODE_PATTERN = /^[a-z][a-z0-9_]{0,99}$/;
const ID_PATTERN = /^[A-Za-z0-9._:|-]{1,128}$/;
const TRACE_ID_PATTERN = /^[0-9a-f]{32}$/;

function safe(value: string | undefined, pattern: RegExp) {
  return value && pattern.test(value) ? value : undefined;
}

function headersFor(body: ApiProblemBody, retryAfter?: string) {
  return {
    "content-type": PROBLEM_CONTENT_TYPE,
    ...(body.flowId ? { "x-flow-id": body.flowId } : {}),
    ...(retryAfter && /^\d{1,6}$/.test(retryAfter)
      ? { "retry-after": retryAfter }
      : {}),
  };
}

/** A problem produced by the BFF itself (for example its own validation). */
export function createApiProblem(
  status: number,
  title: string,
  options: Readonly<{
    code?: string;
    /** Fixed, safe explanatory text. */
    detail?: string;
    errors?: Readonly<Record<string, ReadonlyArray<string>>>;
  }> = {},
): ApiProblem {
  const errors =
    options.errors && Object.keys(options.errors).length > 0
      ? options.errors
      : undefined;
  const body: ApiProblemBody = {
    code:
      options.code ??
      (status === 400 && errors
        ? "validation_failed"
        : genericProblemCode(status)),
    status,
    title,
    ...(options.detail ? { detail: options.detail } : {}),
    ...(errors ? { errors } : {}),
  };
  return { body, headers: headersFor(body), status };
}

/** A BFF request rejected by its own input validation (400 `validation_failed`). */
export function createValidationProblem(
  title: string,
  errors?: Readonly<Record<string, ReadonlyArray<string>>>,
): ApiProblem {
  return createApiProblem(400, title, { code: "validation_failed", errors });
}

/**
 * The browser-facing problem for a failed backend call. The status and the
 * backend's stable `code` pass through (a missing code gets the generic one
 * for its status); ids are copied only when they have a safe shape. A call
 * that never got a response (network, timeout) becomes 503
 * `service_unavailable`; anything that is not an `ApiError` becomes 500
 * `internal_error`.
 */
export function problemFromError(error: unknown): ApiProblem {
  if (!isApiError(error)) {
    return createApiProblem(500, "Unexpected error", {
      code: "internal_error",
    });
  }
  const status = error.status ?? 503;
  const errors =
    Object.keys(error.validationErrors).length > 0
      ? error.validationErrors
      : undefined;
  const correlationId = safe(error.correlationId, ID_PATTERN);
  const flowId = isValidFlowId(error.flowId) ? error.flowId : undefined;
  const traceId = safe(error.traceId, TRACE_ID_PATTERN);
  const body: ApiProblemBody = {
    code:
      safe(error.code, CODE_PATTERN) ??
      (error.status === undefined
        ? "service_unavailable"
        : genericProblemCode(status)),
    detail: error.safeMessage,
    status,
    title: error.title || "Request failed",
    ...(error.problemType ? { type: error.problemType } : {}),
    ...(correlationId ? { correlationId } : {}),
    ...(flowId ? { flowId } : {}),
    ...(traceId ? { traceId } : {}),
    ...(errors ? { errors } : {}),
  };
  return { body, headers: headersFor(body, error.retryAfter), status };
}

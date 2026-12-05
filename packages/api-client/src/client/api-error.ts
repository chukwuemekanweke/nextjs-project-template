export type ValidationErrors = Readonly<Record<string, ReadonlyArray<string>>>;

export type ApiErrorKind =
  | "cancelled"
  | "conflict"
  | "forbidden"
  | "locked"
  | "network"
  | "not-found"
  | "rate-limited"
  | "server"
  | "timeout"
  | "unauthorized"
  | "unexpected"
  | "validation";

export interface ApiErrorResponseMetadata {
  headers: Readonly<Record<string, string>>;
  status: number;
  statusText: string;
}

export interface ApiErrorOptions {
  cause?: unknown;
  code?: string;
  correlationId?: string;
  detail?: string;
  extensions?: Readonly<Record<string, unknown>>;
  flowId?: string;
  instance?: string;
  kind: ApiErrorKind;
  method?: string;
  path?: string;
  problemType?: string;
  response?: ApiErrorResponseMetadata;
  retryAfter?: string;
  safeMessage: string;
  status?: number;
  title?: string;
  traceId?: string;
  validationErrors?: ValidationErrors;
}

/**
 * A failed API call. Backend errors follow the RFC 9457 problem contract:
 * branch on `code` (stable, additive) with a fallback on `status`/`kind`,
 * never on `title`, `detail` or validation messages. `correlationId` is the
 * backend request id (audit rows, logs) and `traceId` the optional W3C trace
 * id; both are safe to show in support-facing UI. `flowId` is the business
 * journey id echoed from `X-Flow-Id`.
 */
export class ApiError extends Error {
  readonly code: string | undefined;
  readonly correlationId: string | undefined;
  readonly detail: string | undefined;
  readonly extensions: Readonly<Record<string, unknown>>;
  readonly flowId: string | undefined;
  readonly instance: string | undefined;
  readonly kind: ApiErrorKind;
  readonly method: string | undefined;
  readonly path: string | undefined;
  readonly problemType: string | undefined;
  readonly response: ApiErrorResponseMetadata | undefined;
  readonly retryAfter: string | undefined;
  readonly safeMessage: string;
  readonly status: number | undefined;
  readonly title: string;
  readonly traceId: string | undefined;
  readonly validationErrors: ValidationErrors;
  readonly isNetworkError: boolean;
  readonly isCancelled: boolean;

  constructor(options: ApiErrorOptions) {
    super(options.safeMessage, { cause: options.cause });
    this.name = "ApiError";
    this.code = options.code;
    this.correlationId = options.correlationId;
    this.detail = options.detail;
    this.extensions = options.extensions ?? {};
    this.flowId = options.flowId;
    this.instance = options.instance;
    this.kind = options.kind;
    this.method = options.method;
    this.path = options.path;
    this.problemType = options.problemType;
    this.response = options.response;
    this.retryAfter = options.retryAfter;
    this.safeMessage = options.safeMessage;
    this.status = options.status;
    this.title = options.title ?? options.safeMessage;
    this.traceId = options.traceId;
    this.validationErrors = options.validationErrors ?? {};
    this.isNetworkError = options.kind === "network";
    this.isCancelled = options.kind === "cancelled";
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}

export type QueryPrimitive =
  string | number | boolean | bigint | Date | null | undefined;
export type QueryValue = QueryPrimitive | ReadonlyArray<QueryPrimitive>;

export interface NextFetchOptions {
  revalidate?: false | 0 | number;
  tags?: ReadonlyArray<string>;
}

/** Status and headers of a successful response, for callers that need them. */
export interface ApiResponseMetadata {
  headers: Readonly<Record<string, string>>;
  status: number;
  statusText: string;
}

export interface ApiRequest<TBody = unknown> {
  /** Reject unexpected file streams before reading a JSON-only operation. */
  jsonOnly?: boolean;
  body?: TBody;
  cache?: RequestCache;
  credentials?: RequestCredentials;
  headers?: HeadersInit;
  method: string;
  next?: NextFetchOptions;
  /**
   * Called with the metadata of a successful response before its payload is
   * returned, for operations whose success status carries meaning (for
   * example `201 Created` versus an idempotent `200 OK` replay).
   */
  onResponse?: (response: ApiResponseMetadata) => void;
  path: string;
  pathParams?: Readonly<Record<string, QueryPrimitive>>;
  query?: Readonly<Record<string, QueryValue>> | object;
  signal?: AbortSignal;
  timeoutMs?: number;
  correlationId?: string;
  /**
   * Business journey id sent as `X-Flow-Id` (checkout, onboarding, MFA):
   * at most 128 characters of `A-Z a-z 0-9 . _ : -`. The backend replaces
   * any other value, so read the id back from the response.
   */
  flowId?: string;
}

export type ApiOperationOptions = Pick<
  ApiRequest,
  | "cache"
  | "correlationId"
  | "credentials"
  | "flowId"
  | "headers"
  | "next"
  | "onResponse"
  | "signal"
  | "timeoutMs"
>;

export interface ApiTransport {
  request<TResponse, TBody = unknown>(
    request: ApiRequest<TBody>,
  ): Promise<TResponse>;
  get<TResponse>(
    path: string,
    options?: ApiOperationOptions,
  ): Promise<TResponse>;
  post<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: ApiOperationOptions,
  ): Promise<TResponse>;
  put<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: ApiOperationOptions,
  ): Promise<TResponse>;
  patch<TResponse, TBody = unknown>(
    path: string,
    body?: TBody,
    options?: ApiOperationOptions,
  ): Promise<TResponse>;
  delete<TResponse>(
    path: string,
    options?: ApiOperationOptions,
  ): Promise<TResponse>;
}

export interface ApiClientConfiguration {
  baseUrl: string;
  credentials?: RequestCredentials;
  defaultCache?: RequestCache;
  defaultHeaders?: HeadersInit | (() => HeadersInit | Promise<HeadersInit>);
  fetch?: typeof globalThis.fetch;
  getAccessToken?: () =>
    string | null | undefined | Promise<string | null | undefined>;
  createCorrelationId?: () => string;
  getCorrelationId?: () => string | undefined | Promise<string | undefined>;
  timeoutMs?: number;
}

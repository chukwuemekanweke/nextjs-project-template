import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminAuditLogsOperations as operations,
  type AdminAuditLogPage,
  type AdminAuditExportAcceptedResponse,
  type ExportAdminAuditLogsRequest,
  type ListAdminAuditLogsQuery,
} from "./contracts";

/** Empty strings are omitted: the backend treats an empty filter as invalid. */
const optional = (value: string | undefined) => value || undefined;

export const listAdminAuditLogs = (
  client: ApiTransport,
  query: ListAdminAuditLogsQuery = {},
  options?: ApiOperationOptions,
) =>
  client.request<AdminAuditLogPage>({
    ...operations.list,
    ...options,
    query: {
      Action: optional(query.action),
      ActorUserId: optional(query.actorUserId),
      CorrelationId: optional(query.correlationId),
      Cursor: optional(query.cursor),
      FromUtc: optional(query.fromUtc),
      Limit: query.limit,
      Search: optional(query.search),
      TargetId: optional(query.targetId),
      TargetType: optional(query.targetType),
      TenantId: optional(query.tenantId),
      ToUtc: optional(query.toUtc),
    },
  });

const IDEMPOTENCY_KEY = "Idempotency-Key";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const requestAdminAuditExport = (
  client: ApiTransport,
  request: ExportAdminAuditLogsRequest,
  idempotencyKey: string,
  options?: ApiOperationOptions,
) => {
  if (!UUID.test(idempotencyKey)) {
    throw new TypeError("A non-empty UUID idempotency key is required.");
  }
  const headers = new Headers(options?.headers);
  headers.set(IDEMPOTENCY_KEY, idempotencyKey);
  return client.request<
    AdminAuditExportAcceptedResponse,
    ExportAdminAuditLogsRequest
  >({
    ...operations.requestExport,
    ...options,
    body: request,
    headers,
  });
};

import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminAuditLogsOperations as operations,
  type AdminAuditLogPage,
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
      FromUtc: optional(query.fromUtc),
      Page: query.page,
      PageSize: query.pageSize,
      Search: optional(query.search),
      TargetId: optional(query.targetId),
      TargetType: optional(query.targetType),
      TenantId: optional(query.tenantId),
      ToUtc: optional(query.toUtc),
    },
  });

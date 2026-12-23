import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  ExportAdminAuditLogsRequest,
  ListAdminAuditLogsQuery,
} from "./contracts";
import { listAdminAuditLogs, requestAdminAuditExport } from "./operations";

export function createAdminAuditLogsClient(transport: ApiTransport) {
  return {
    list: (query?: ListAdminAuditLogsQuery, options?: ApiOperationOptions) =>
      listAdminAuditLogs(transport, query, options),
    requestExport: (
      request: ExportAdminAuditLogsRequest,
      idempotencyKey: string,
      options?: ApiOperationOptions,
    ) => requestAdminAuditExport(transport, request, idempotencyKey, options),
  };
}

export type AdminAuditLogsClient = ReturnType<
  typeof createAdminAuditLogsClient
>;

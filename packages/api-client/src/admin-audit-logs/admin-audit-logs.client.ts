import type { ApiOperationOptions, ApiTransport } from "../client";
import type { ListAdminAuditLogsQuery } from "./contracts";
import { listAdminAuditLogs } from "./operations";

export function createAdminAuditLogsClient(transport: ApiTransport) {
  return {
    list: (query?: ListAdminAuditLogsQuery, options?: ApiOperationOptions) =>
      listAdminAuditLogs(transport, query, options),
  };
}

export type AdminAuditLogsClient = ReturnType<
  typeof createAdminAuditLogsClient
>;

import type {
  AdminAuditLogsClient,
  ExportAdminAuditLogsRequest,
} from "@template/api-client/admin-audit-logs";
import { mutationOptions } from "@tanstack/react-query";
import { adminAuditLogKeys } from "./admin-audit-logs.keys";

export const requestAdminAuditExportMutationOptions = (
  client: AdminAuditLogsClient,
) =>
  mutationOptions({
    mutationKey: [...adminAuditLogKeys.all, "request-export"],
    mutationFn: (variables: {
      idempotencyKey: string;
      request: ExportAdminAuditLogsRequest;
    }) => client.requestExport(variables.request, variables.idempotencyKey),
    retry: false,
  });

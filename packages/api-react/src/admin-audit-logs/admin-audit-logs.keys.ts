import type { ListAdminAuditLogsQuery } from "@template/api-client/admin-audit-logs";

/** Every effective filter, cursor and limit is cached independently. */
export const adminAuditLogKeys = {
  all: ["admin-audit-logs"] as const,
  lists: () => [...adminAuditLogKeys.all, "list"] as const,
  list: (query: ListAdminAuditLogsQuery) =>
    [...adminAuditLogKeys.lists(), query] as const,
};

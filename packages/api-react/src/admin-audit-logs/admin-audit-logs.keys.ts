import type { ListAdminAuditLogsQuery } from "@template/api-client/admin-audit-logs";

/** The key holds every effective filter and the page, so each combination is cached apart. */
export const adminAuditLogKeys = {
  all: ["admin-audit-logs"] as const,
  lists: () => [...adminAuditLogKeys.all, "list"] as const,
  list: (query: ListAdminAuditLogsQuery) =>
    [...adminAuditLogKeys.lists(), query] as const,
};

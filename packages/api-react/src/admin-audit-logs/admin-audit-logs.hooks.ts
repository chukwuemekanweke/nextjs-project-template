"use client";

import type { ListAdminAuditLogsQuery } from "@template/api-client/admin-audit-logs";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  adminAuditLogsQueryOptions,
  type AdminAuditLogsQueryOptions,
} from "./admin-audit-logs.queries";

export const useAdminAuditLogs = (
  query: ListAdminAuditLogsQuery,
  options?: AdminAuditLogsQueryOptions,
) =>
  useQuery(
    adminAuditLogsQueryOptions(useApiClient().adminAuditLogs, query, options),
  );

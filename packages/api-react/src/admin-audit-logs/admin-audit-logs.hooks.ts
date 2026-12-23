"use client";

import type { ListAdminAuditLogsQuery } from "@template/api-client/admin-audit-logs";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  adminAuditLogsQueryOptions,
  type AdminAuditLogsQueryOptions,
} from "./admin-audit-logs.queries";
import { requestAdminAuditExportMutationOptions } from "./admin-audit-logs.mutations";

export const useAdminAuditLogs = (
  query: ListAdminAuditLogsQuery,
  options?: AdminAuditLogsQueryOptions,
) =>
  useQuery(
    adminAuditLogsQueryOptions(useApiClient().adminAuditLogs, query, options),
  );

export const useRequestAdminAuditExport = () =>
  useMutation(
    requestAdminAuditExportMutationOptions(useApiClient().adminAuditLogs),
  );

import {
  adminAuditLogsOperations as operations,
  type AdminAuditLogsClient,
  type ListAdminAuditLogsQuery,
} from "@template/api-client/admin-audit-logs";
import { keepPreviousData } from "@tanstack/react-query";
import { getQueryOptions } from "../query-client/get-query-options";
import { adminAuditLogKeys as keys } from "./admin-audit-logs.keys";

export type AdminAuditLogsQueryOptions = Readonly<{
  /** `false` while the caller's filters are invalid: nothing is requested. */
  enabled?: boolean;
}>;

/*
 * One cursor result from the audit journal. The previous result stays on
 * screen while the next filter or cursor loads (`placeholderData`); callers label it with
 * `isPlaceholderData`. 4xx responses are not retried (`shouldRetryQuery`)
 * and a failed read stays an error: nothing substitutes sample data.
 */
export const adminAuditLogsQueryOptions = (
  client: AdminAuditLogsClient,
  query: ListAdminAuditLogsQuery,
  { enabled = true }: AdminAuditLogsQueryOptions = {},
) =>
  getQueryOptions(operations.list, {
    enabled,
    placeholderData: keepPreviousData,
    queryKey: keys.list(query),
    queryFn: ({ signal }) => client.list(query, { signal }),
  });

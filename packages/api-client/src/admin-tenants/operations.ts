import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminTenantsOperations as operations,
  type ListAdminTenantsQuery,
  type ListAdminTenantsResponse,
} from "./contracts";

/** Backend query names (PascalCase, bound by ASP.NET `[FromQuery]`). */
export function adminTenantsQueryParams(query: ListAdminTenantsQuery) {
  return {
    Cursor: query.cursor,
    Limit: query.limit,
    Search: query.search,
  };
}

export const listAdminTenants = (
  client: ApiTransport,
  query: ListAdminTenantsQuery = {},
  options?: ApiOperationOptions,
) =>
  client.request<ListAdminTenantsResponse>({
    ...operations.list,
    ...options,
    query: adminTenantsQueryParams(query),
  });

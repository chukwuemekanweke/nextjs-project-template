import {
  adminTenantsOperations as operations,
  type AdminTenantsClient,
  type ListAdminTenantsQuery,
} from "@template/api-client/admin-tenants";
import { getInfiniteQueryOptions } from "../query-client/get-infinite-query-options";
import { adminTenantKeys as keys } from "./admin-tenants.keys";

/** Cursor-paged tenant directory search (`subscriptions.allocate`). */
export const adminTenantsQueryOptions = (
  client: AdminTenantsClient,
  query: Omit<ListAdminTenantsQuery, "cursor">,
) => {
  const search = query.search?.trim() || undefined;
  return getInfiniteQueryOptions(operations.list, {
    initialPageParam: undefined as string | undefined,
    queryKey: keys.list(query),
    queryFn: ({ pageParam, signal }) =>
      client.list(
        { cursor: pageParam, limit: query.limit, search },
        { signal },
      ),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
};

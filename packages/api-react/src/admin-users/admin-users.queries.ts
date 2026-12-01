import type {
  AdminUsersClient,
  ListAdminUsersQuery,
} from "@template/api-client/admin-users";
import { adminUsersOperations } from "@template/api-client/admin-users";
import { getQueryOptions } from "../query-client/get-query-options";
import { adminUserKeys } from "./admin-users.keys";

export const adminUsersListQueryOptions = (
  client: AdminUsersClient,
  query: ListAdminUsersQuery,
) =>
  getQueryOptions(adminUsersOperations.list, {
    queryKey: adminUserKeys.list(query),
    queryFn: ({ signal }) => client.list(query, { signal }),
  });

export const adminUserDetailQueryOptions = (
  client: AdminUsersClient,
  userId: string,
) =>
  getQueryOptions(adminUsersOperations.get, {
    queryKey: adminUserKeys.detail(userId),
    queryFn: ({ signal }) => client.get({ userId }, { signal }),
  });

export const adminUserRolesQueryOptions = (
  client: AdminUsersClient,
  userId: string,
) =>
  getQueryOptions(adminUsersOperations.getRoles, {
    queryKey: adminUserKeys.roles(userId),
    queryFn: ({ signal }) => client.getRoles({ userId }, { signal }),
  });

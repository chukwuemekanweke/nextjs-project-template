"use client";

import { useQuery } from "@tanstack/react-query";
import type { ListAdminUsersQuery } from "@template/api-client/admin-users";
import { useApiClient } from "../query-client/api-provider";
import {
  adminUserDetailQueryOptions,
  adminUserRolesQueryOptions,
  adminUsersListQueryOptions,
} from "./admin-users.queries";

export const useAdminUsers = (
  query: ListAdminUsersQuery,
  options: Readonly<{ enabled?: boolean }> = {},
) =>
  useQuery({
    ...adminUsersListQueryOptions(useApiClient().adminUsers, query),
    enabled: options.enabled ?? true,
  });

export const useAdminUser = (userId: string) =>
  useQuery(adminUserDetailQueryOptions(useApiClient().adminUsers, userId));

export const useAdminUserRoles = (userId: string) =>
  useQuery(adminUserRolesQueryOptions(useApiClient().adminUsers, userId));

"use client";

import { useQuery } from "@tanstack/react-query";
import type { ListAdminUsersQuery } from "@template/api-client/admin-users";
import { useApiClient } from "../query-client/api-provider";
import {
  adminUserDetailQueryOptions,
  adminUserRolesQueryOptions,
  adminUsersListQueryOptions,
} from "./admin-users.queries";

export const useAdminUsers = (query: ListAdminUsersQuery) =>
  useQuery(adminUsersListQueryOptions(useApiClient().adminUsers, query));

export const useAdminUser = (userId: string) =>
  useQuery(adminUserDetailQueryOptions(useApiClient().adminUsers, userId));

export const useAdminUserRoles = (userId: string) =>
  useQuery(adminUserRolesQueryOptions(useApiClient().adminUsers, userId));

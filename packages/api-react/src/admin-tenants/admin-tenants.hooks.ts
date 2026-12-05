"use client";

import type { ListAdminTenantsQuery } from "@template/api-client/admin-tenants";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import { adminTenantsQueryOptions } from "./admin-tenants.queries";

export const useAdminTenants = (query: Omit<ListAdminTenantsQuery, "cursor">) =>
  useInfiniteQuery(
    adminTenantsQueryOptions(useApiClient().adminTenants, query),
  );

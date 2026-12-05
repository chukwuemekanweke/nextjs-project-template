import type { ListAdminTenantsQuery } from "@template/api-client/admin-tenants";

/** Keyed by the trimmed search and page size, never by cursor. */
export const adminTenantKeys = {
  all: ["admin-tenants"] as const,
  lists: () => [...adminTenantKeys.all, "list"] as const,
  list: (query: Omit<ListAdminTenantsQuery, "cursor">) =>
    [
      ...adminTenantKeys.lists(),
      {
        ...(query.search?.trim() ? { search: query.search.trim() } : {}),
        ...(query.limit === undefined ? {} : { limit: query.limit }),
      },
    ] as const,
};

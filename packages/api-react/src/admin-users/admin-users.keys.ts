import type { ListAdminUsersQuery } from "@template/api-client/admin-users";

export const adminUserKeys = {
  all: ["admin-users"] as const,
  lists: () => [...adminUserKeys.all, "list"] as const,
  list: (query: ListAdminUsersQuery) =>
    [...adminUserKeys.lists(), query] as const,
  details: () => [...adminUserKeys.all, "detail"] as const,
  detail: (userId: string) => [...adminUserKeys.details(), userId] as const,
  roles: (userId: string) =>
    [...adminUserKeys.detail(userId), "roles"] as const,
  sessions: (userId: string) =>
    [...adminUserKeys.detail(userId), "sessions"] as const,
};

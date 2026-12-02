import type {
  ActiveUserAnalyticsQuery,
  ActiveUsersQuery,
} from "@template/api-client/admin-active-user-analytics";

export const activeUserAnalyticsKeys = {
  all: ["admin-active-user-analytics"] as const,
  analytics: (query: ActiveUserAnalyticsQuery) =>
    [...activeUserAnalyticsKeys.all, "analytics", query] as const,
  users: (query: ActiveUsersQuery) =>
    [...activeUserAnalyticsKeys.all, "users", query] as const,
};

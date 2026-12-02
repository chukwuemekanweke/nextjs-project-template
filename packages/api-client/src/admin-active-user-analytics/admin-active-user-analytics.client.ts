import type { ApiOperationOptions, ApiTransport } from "../client";
import type { ActiveUserAnalyticsQuery, ActiveUsersQuery } from "./contracts";
import { getActiveUserAnalytics, listActiveUsers } from "./operations";

export function createAdminActiveUserAnalyticsClient(transport: ApiTransport) {
  return {
    analytics: (
      query: ActiveUserAnalyticsQuery,
      options?: ApiOperationOptions,
    ) => getActiveUserAnalytics(transport, query, options),
    users: (query: ActiveUsersQuery, options?: ApiOperationOptions) =>
      listActiveUsers(transport, query, options),
  };
}

export type AdminActiveUserAnalyticsClient = ReturnType<
  typeof createAdminActiveUserAnalyticsClient
>;

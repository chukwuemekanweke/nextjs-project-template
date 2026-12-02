import type {
  ActiveUserAnalyticsQuery,
  ActiveUsersQuery,
  AdminActiveUserAnalyticsClient,
} from "@template/api-client/admin-active-user-analytics";
import { adminActiveUserAnalyticsOperations as operations } from "@template/api-client/admin-active-user-analytics";
import { getQueryOptions } from "../query-client/get-query-options";
import { activeUserAnalyticsKeys as keys } from "./admin-active-user-analytics.keys";

export const activeUserAnalyticsQueryOptions = (
  client: AdminActiveUserAnalyticsClient,
  query: ActiveUserAnalyticsQuery,
) =>
  getQueryOptions(operations.analytics, {
    queryKey: keys.analytics(query),
    queryFn: ({ signal }) => client.analytics(query, { signal }),
  });

export const activeUsersQueryOptions = (
  client: AdminActiveUserAnalyticsClient,
  query: ActiveUsersQuery,
) =>
  getQueryOptions(operations.users, {
    queryKey: keys.users(query),
    queryFn: ({ signal }) => client.users(query, { signal }),
  });

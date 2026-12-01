import type {
  AdminRegistrationAnalyticsClient,
  RegistrationAnalyticsQuery,
  RegistrationUsersQuery,
} from "@template/api-client/admin-registration-analytics";
import { adminRegistrationAnalyticsOperations as operations } from "@template/api-client/admin-registration-analytics";
import { getQueryOptions } from "../query-client/get-query-options";
import { registrationAnalyticsKeys as keys } from "./admin-registration-analytics.keys";
export const registrationAnalyticsQueryOptions = (
  client: AdminRegistrationAnalyticsClient,
  query: RegistrationAnalyticsQuery,
) =>
  getQueryOptions(operations.analytics, {
    queryKey: keys.analytics(query),
    queryFn: ({ signal }) => client.analytics(query, { signal }),
  });
export const registeredUsersQueryOptions = (
  client: AdminRegistrationAnalyticsClient,
  query: RegistrationUsersQuery,
) =>
  getQueryOptions(operations.users, {
    queryKey: keys.users(query),
    queryFn: ({ signal }) => client.users(query, { signal }),
  });

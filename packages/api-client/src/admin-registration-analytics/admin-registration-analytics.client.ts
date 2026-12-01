import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  RegistrationAnalyticsQuery,
  RegistrationUsersQuery,
} from "./contracts";
import { getRegistrationAnalytics, listRegisteredUsers } from "./operations";
export function createAdminRegistrationAnalyticsClient(
  transport: ApiTransport,
) {
  return {
    analytics: (
      query: RegistrationAnalyticsQuery,
      options?: ApiOperationOptions,
    ) => getRegistrationAnalytics(transport, query, options),
    users: (query: RegistrationUsersQuery, options?: ApiOperationOptions) =>
      listRegisteredUsers(transport, query, options),
  };
}
export type AdminRegistrationAnalyticsClient = ReturnType<
  typeof createAdminRegistrationAnalyticsClient
>;

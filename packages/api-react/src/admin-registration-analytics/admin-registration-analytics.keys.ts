import type {
  RegistrationAnalyticsQuery,
  RegistrationUsersQuery,
} from "@template/api-client/admin-registration-analytics";
export const registrationAnalyticsKeys = {
  all: ["admin-registration-analytics"] as const,
  analytics: (q: RegistrationAnalyticsQuery) =>
    [...registrationAnalyticsKeys.all, "analytics", q] as const,
  users: (q: RegistrationUsersQuery) =>
    [...registrationAnalyticsKeys.all, "users", q] as const,
};

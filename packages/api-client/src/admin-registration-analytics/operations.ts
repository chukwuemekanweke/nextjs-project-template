import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminRegistrationAnalyticsOperations as operations,
  type RegisteredUserPage,
  type RegistrationAnalyticsQuery,
  type RegistrationAnalyticsResponse,
  type RegistrationUsersQuery,
} from "./contracts";
export const getRegistrationAnalytics = (
  client: ApiTransport,
  query: RegistrationAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<RegistrationAnalyticsResponse>({
    ...operations.analytics,
    ...options,
    query: {
      From: query.from,
      Interval: query.interval,
      TenantId: query.tenantId,
      To: query.to,
    },
  });
export const listRegisteredUsers = (
  client: ApiTransport,
  query: RegistrationUsersQuery,
  options?: ApiOperationOptions,
) =>
  client.request<RegisteredUserPage>({
    ...operations.users,
    ...options,
    query: {
      From: query.from,
      Page: query.page,
      PageSize: query.pageSize,
      TenantId: query.tenantId,
      To: query.to,
    },
  });

import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminActiveUserAnalyticsOperations as operations,
  type ActiveUserAnalyticsQuery,
  type ActiveUserAnalyticsResponse,
  type ActiveUserListPage,
  type ActiveUsersQuery,
} from "./contracts";

export const getActiveUserAnalytics = (
  client: ApiTransport,
  query: ActiveUserAnalyticsQuery,
  options?: ApiOperationOptions,
) =>
  client.request<ActiveUserAnalyticsResponse>({
    ...operations.analytics,
    ...options,
    query: { From: query.from, TenantId: query.tenantId, To: query.to },
  });

export const listActiveUsers = (
  client: ApiTransport,
  query: ActiveUsersQuery,
  options?: ApiOperationOptions,
) =>
  client.request<ActiveUserListPage>({
    ...operations.users,
    ...options,
    query: {
      Date: query.date,
      Page: query.page,
      PageSize: query.pageSize,
      TenantId: query.tenantId,
    },
  });

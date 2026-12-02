"use client";

import type {
  ActiveUserAnalyticsQuery,
  ActiveUsersQuery,
} from "@template/api-client/admin-active-user-analytics";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  activeUserAnalyticsQueryOptions,
  activeUsersQueryOptions,
} from "./admin-active-user-analytics.queries";

export const useActiveUserAnalytics = (query: ActiveUserAnalyticsQuery) =>
  useQuery(
    activeUserAnalyticsQueryOptions(
      useApiClient().adminActiveUserAnalytics,
      query,
    ),
  );

export const useActiveUsers = (query: ActiveUsersQuery) =>
  useQuery(
    activeUsersQueryOptions(useApiClient().adminActiveUserAnalytics, query),
  );

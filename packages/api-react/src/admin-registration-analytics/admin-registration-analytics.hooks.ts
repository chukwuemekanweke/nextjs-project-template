"use client";
import type {
  RegistrationAnalyticsQuery,
  RegistrationUsersQuery,
} from "@template/api-client/admin-registration-analytics";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  registeredUsersQueryOptions,
  registrationAnalyticsQueryOptions,
} from "./admin-registration-analytics.queries";
export const useRegistrationAnalytics = (q: RegistrationAnalyticsQuery) =>
  useQuery(
    registrationAnalyticsQueryOptions(
      useApiClient().adminRegistrationAnalytics,
      q,
    ),
  );
export const useRegisteredUsers = (q: RegistrationUsersQuery) =>
  useQuery(
    registeredUsersQueryOptions(useApiClient().adminRegistrationAnalytics, q),
  );

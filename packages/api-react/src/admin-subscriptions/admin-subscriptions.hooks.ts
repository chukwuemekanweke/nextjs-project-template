"use client";

import type {
  AdminSubscriptionDetailQuery,
  ListAdminSubscriptionsQuery,
} from "@template/api-client/admin-subscriptions";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  allocateAdminSubscriptionMutationOptions,
  cancelAdminSubscriptionAtPeriodEndMutationOptions,
  cancelAdminSubscriptionImmediatelyMutationOptions,
  retryAdminSubscriptionFulfillmentMutationOptions,
} from "./admin-subscriptions.mutations";
import {
  adminSubscriptionDetailQueryOptions,
  adminSubscriptionsListQueryOptions,
} from "./admin-subscriptions.queries";

export const useAdminSubscriptionsList = (
  query: Omit<ListAdminSubscriptionsQuery, "cursor">,
) =>
  useInfiniteQuery(
    adminSubscriptionsListQueryOptions(
      useApiClient().adminSubscriptions,
      query,
    ),
  );

export const useAdminSubscription = (
  subscriptionId: string,
  query: AdminSubscriptionDetailQuery = {},
) =>
  useQuery(
    adminSubscriptionDetailQueryOptions(
      useApiClient().adminSubscriptions,
      subscriptionId,
      query,
    ),
  );

export function useCancelAdminSubscriptionImmediately() {
  const client = useApiClient().adminSubscriptions;
  return useMutation(
    cancelAdminSubscriptionImmediatelyMutationOptions(client, useQueryClient()),
  );
}

export function useCancelAdminSubscriptionAtPeriodEnd() {
  const client = useApiClient().adminSubscriptions;
  return useMutation(
    cancelAdminSubscriptionAtPeriodEndMutationOptions(client, useQueryClient()),
  );
}

export function useRetryAdminSubscriptionFulfillment() {
  const client = useApiClient().adminSubscriptions;
  return useMutation(
    retryAdminSubscriptionFulfillmentMutationOptions(client, useQueryClient()),
  );
}

export function useAllocateAdminSubscription() {
  const client = useApiClient().adminSubscriptions;
  return useMutation(
    allocateAdminSubscriptionMutationOptions(client, useQueryClient()),
  );
}

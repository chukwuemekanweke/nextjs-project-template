"use client";

import type { ListAdminSubscriptionPlansQuery } from "@template/api-client/admin-subscription-plans";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  createAdminSubscriptionPlanMutationOptions,
  setAdminSubscriptionPlanActivationMutationOptions,
  updateAdminSubscriptionPlanMutationOptions,
} from "./admin-subscription-plans.mutations";
import { adminSubscriptionPlansQueryOptions } from "./admin-subscription-plans.queries";

export const useAdminSubscriptionPlans = (
  query: ListAdminSubscriptionPlansQuery = {},
) =>
  useQuery(
    adminSubscriptionPlansQueryOptions(
      useApiClient().adminSubscriptionPlans,
      query,
    ),
  );

export function useCreateAdminSubscriptionPlan() {
  const client = useApiClient().adminSubscriptionPlans;
  return useMutation(
    createAdminSubscriptionPlanMutationOptions(client, useQueryClient()),
  );
}

export function useUpdateAdminSubscriptionPlan() {
  const client = useApiClient().adminSubscriptionPlans;
  return useMutation(
    updateAdminSubscriptionPlanMutationOptions(client, useQueryClient()),
  );
}

export function useSetAdminSubscriptionPlanActivation() {
  const client = useApiClient().adminSubscriptionPlans;
  return useMutation(
    setAdminSubscriptionPlanActivationMutationOptions(client, useQueryClient()),
  );
}

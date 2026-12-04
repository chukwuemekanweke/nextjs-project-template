import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import type {
  AdminSubscriptionPlansClient,
  CreateAdminSubscriptionPlanRequest,
  SetAdminSubscriptionPlanActivationRequest,
  UpdateAdminSubscriptionPlanRequest,
} from "@template/api-client/admin-subscription-plans";
import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import { adminSubscriptionPlanKeys as keys } from "./admin-subscription-plans.keys";

/*
 * Plan writes require a fresh authenticator code. The code travels to the
 * same-origin BFF in a header; the BFF exchanges it for a single-use proof
 * bound to this exact request. Mutations never retry: a consumed proof cannot
 * be replayed, so a retry is a new, explicitly confirmed attempt.
 */

type StepUp = Readonly<{ stepUpCode: string }>;
const stepUpHeaders = ({ stepUpCode }: StepUp) => ({
  headers: { [ADMIN_STEP_UP_CODE_HEADER]: stepUpCode },
});

const invalidatePlans = (queryClient?: QueryClient) =>
  queryClient?.invalidateQueries({ queryKey: keys.all });

export const createAdminSubscriptionPlanMutationOptions = (
  client: AdminSubscriptionPlansClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...keys.all, "create"],
    mutationFn: (
      variables: StepUp &
        Readonly<{ request: CreateAdminSubscriptionPlanRequest }>,
    ) => client.create(variables.request, stepUpHeaders(variables)),
    onSuccess: () => invalidatePlans(queryClient),
    retry: false,
  });

export const updateAdminSubscriptionPlanMutationOptions = (
  client: AdminSubscriptionPlansClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...keys.all, "update"],
    mutationFn: (
      variables: StepUp &
        Readonly<{
          planId: string;
          request: UpdateAdminSubscriptionPlanRequest;
        }>,
    ) =>
      client.update(
        { planId: variables.planId },
        variables.request,
        stepUpHeaders(variables),
      ),
    onSuccess: () => invalidatePlans(queryClient),
    retry: false,
  });

export const setAdminSubscriptionPlanActivationMutationOptions = (
  client: AdminSubscriptionPlansClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...keys.all, "set-activation"],
    mutationFn: (
      variables: StepUp &
        Readonly<{
          planId: string;
          request: SetAdminSubscriptionPlanActivationRequest;
        }>,
    ) =>
      client.setActivation(
        { planId: variables.planId },
        variables.request,
        stepUpHeaders(variables),
      ),
    onSuccess: () => invalidatePlans(queryClient),
    retry: false,
  });

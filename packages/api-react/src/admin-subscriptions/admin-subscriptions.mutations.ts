import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import type {
  AdminSubscriptionsClient,
  AllocateAdminSubscriptionRequest,
  AllocateAdminSubscriptionResponse,
} from "@template/api-client/admin-subscriptions";
import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import { adminUserKeys } from "../admin-users/admin-users.keys";
import { adminSubscriptionKeys as keys } from "./admin-subscriptions.keys";

/*
 * Lifecycle actions need a fresh authenticator code, sent to the same-origin
 * BFF in a header and exchanged there for a single-use proof bound to this
 * exact request. Mutations never retry (a consumed proof cannot be
 * replayed). On success the list and the subscription's detail are re-read
 * so the page shows the backend's state, not an assumed one.
 */

export type AdminSubscriptionActionVariables = Readonly<{
  subscriptionId: string;
  tenantId: string;
  reason: string;
  stepUpCode: string;
}>;

const stepUpHeaders = (stepUpCode: string) => ({
  headers: { [ADMIN_STEP_UP_CODE_HEADER]: stepUpCode },
});

const refresh = (
  queryClient: QueryClient | undefined,
  subscriptionId: string,
) =>
  Promise.all([
    queryClient?.invalidateQueries({ queryKey: keys.lists() }),
    queryClient?.invalidateQueries({
      queryKey: [...keys.details(), subscriptionId],
    }),
  ]);

export const cancelAdminSubscriptionImmediatelyMutationOptions = (
  client: AdminSubscriptionsClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...keys.all, "cancel-immediately"],
    mutationFn: (variables: AdminSubscriptionActionVariables) =>
      client.cancelImmediately(
        { subscriptionId: variables.subscriptionId },
        { reason: variables.reason, tenantId: variables.tenantId },
        stepUpHeaders(variables.stepUpCode),
      ),
    onSuccess: (_data, { subscriptionId }) =>
      refresh(queryClient, subscriptionId),
    retry: false,
  });

export const cancelAdminSubscriptionAtPeriodEndMutationOptions = (
  client: AdminSubscriptionsClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...keys.all, "cancel-at-period-end"],
    mutationFn: (variables: AdminSubscriptionActionVariables) =>
      client.cancelAtPeriodEnd(
        { subscriptionId: variables.subscriptionId },
        { reason: variables.reason, tenantId: variables.tenantId },
        stepUpHeaders(variables.stepUpCode),
      ),
    onSuccess: (_data, { subscriptionId }) =>
      refresh(queryClient, subscriptionId),
    retry: false,
  });

/** `202 Accepted` means requested, not fulfilled; the detail is re-read. */
export const retryAdminSubscriptionFulfillmentMutationOptions = (
  client: AdminSubscriptionsClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...keys.all, "retry-purchase-fulfillment"],
    mutationFn: (variables: AdminSubscriptionActionVariables) =>
      client.retryPurchaseFulfillment(
        { subscriptionId: variables.subscriptionId },
        { reason: variables.reason, tenantId: variables.tenantId },
        stepUpHeaders(variables.stepUpCode),
      ),
    onSuccess: (_data, { subscriptionId }) =>
      refresh(queryClient, subscriptionId),
    retry: false,
  });

export type AllocateAdminSubscriptionVariables = Readonly<{
  /** Sent unchanged; the BFF binds the step-up proof to this exact body. */
  request: AllocateAdminSubscriptionRequest;
  stepUpCode: string;
}>;

export type AllocateAdminSubscriptionResult = Readonly<{
  allocation: AllocateAdminSubscriptionResponse;
  /** `200 OK`: the key was already used for this allocation (replay). */
  replayed: boolean;
}>;

/**
 * Complimentary allocation. Never retried automatically: a retry is an
 * explicit resubmission with the same idempotency key and a fresh code.
 * `gcTime: 0` keeps the code out of the mutation cache. On success the
 * subscription lists, the allocated subscription's detail and admin user
 * details (which summarise a user's subscription) are re-read.
 */
export const allocateAdminSubscriptionMutationOptions = (
  client: AdminSubscriptionsClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...keys.all, "allocate"],
    mutationFn: async ({
      request,
      stepUpCode,
    }: AllocateAdminSubscriptionVariables): Promise<AllocateAdminSubscriptionResult> => {
      let status: number | undefined;
      const allocation = await client.allocate(request, {
        ...stepUpHeaders(stepUpCode),
        onResponse: (response) => {
          status = response.status;
        },
      });
      return { allocation, replayed: status === 200 };
    },
    onSuccess: ({ allocation }) =>
      Promise.all([
        refresh(queryClient, allocation.subscriptionId),
        queryClient?.invalidateQueries({ queryKey: adminUserKeys.details() }),
      ]),
    gcTime: 0,
    retry: false,
  });

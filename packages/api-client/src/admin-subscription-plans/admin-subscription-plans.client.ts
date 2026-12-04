import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  AdminSubscriptionPlanPathParams,
  CreateAdminSubscriptionPlanRequest,
  ListAdminSubscriptionPlansQuery,
  SetAdminSubscriptionPlanActivationRequest,
  UpdateAdminSubscriptionPlanRequest,
} from "./contracts";
import {
  createAdminSubscriptionPlan,
  listAdminSubscriptionPlans,
  setAdminSubscriptionPlanActivation,
  updateAdminSubscriptionPlan,
} from "./operations";

export function createAdminSubscriptionPlansClient(transport: ApiTransport) {
  return {
    list: (
      query?: ListAdminSubscriptionPlansQuery,
      options?: ApiOperationOptions,
    ) => listAdminSubscriptionPlans(transport, query, options),
    create: (
      request: CreateAdminSubscriptionPlanRequest,
      options?: ApiOperationOptions,
    ) => createAdminSubscriptionPlan(transport, request, options),
    update: (
      pathParams: AdminSubscriptionPlanPathParams,
      request: UpdateAdminSubscriptionPlanRequest,
      options?: ApiOperationOptions,
    ) => updateAdminSubscriptionPlan(transport, pathParams, request, options),
    setActivation: (
      pathParams: AdminSubscriptionPlanPathParams,
      request: SetAdminSubscriptionPlanActivationRequest,
      options?: ApiOperationOptions,
    ) =>
      setAdminSubscriptionPlanActivation(
        transport,
        pathParams,
        request,
        options,
      ),
  };
}

export type AdminSubscriptionPlansClient = ReturnType<
  typeof createAdminSubscriptionPlansClient
>;

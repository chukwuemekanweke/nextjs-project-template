import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminSubscriptionPlansOperations as operations,
  type AdminSubscriptionPlanPathParams,
  type AdminSubscriptionPlanResponse,
  type CreateAdminSubscriptionPlanRequest,
  type ListAdminSubscriptionPlansQuery,
  type ListAdminSubscriptionPlansResponse,
  type SetAdminSubscriptionPlanActivationRequest,
  type UpdateAdminSubscriptionPlanRequest,
} from "./contracts";

export const listAdminSubscriptionPlans = (
  client: ApiTransport,
  query: ListAdminSubscriptionPlansQuery = {},
  options?: ApiOperationOptions,
) =>
  client.request<ListAdminSubscriptionPlansResponse>({
    ...operations.list,
    ...options,
    query: { IsActive: query.isActive },
  });

export const createAdminSubscriptionPlan = (
  client: ApiTransport,
  request: CreateAdminSubscriptionPlanRequest,
  options?: ApiOperationOptions,
) =>
  client.request<AdminSubscriptionPlanResponse>({
    ...operations.create,
    ...options,
    body: request,
  });

export const updateAdminSubscriptionPlan = (
  client: ApiTransport,
  pathParams: AdminSubscriptionPlanPathParams,
  request: UpdateAdminSubscriptionPlanRequest,
  options?: ApiOperationOptions,
) =>
  client.request<AdminSubscriptionPlanResponse>({
    ...operations.update,
    ...options,
    body: request,
    pathParams,
  });

export const setAdminSubscriptionPlanActivation = (
  client: ApiTransport,
  pathParams: AdminSubscriptionPlanPathParams,
  request: SetAdminSubscriptionPlanActivationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<AdminSubscriptionPlanResponse>({
    ...operations.setActivation,
    ...options,
    body: request,
    pathParams,
  });

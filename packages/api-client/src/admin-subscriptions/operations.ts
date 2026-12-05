import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminSubscriptionsOperations as operations,
  type AdminSubscriptionCancellationRequest,
  type AllocateAdminSubscriptionRequest,
  type AllocateAdminSubscriptionResponse,
  type AdminSubscriptionDetailQuery,
  type AdminSubscriptionDetailResponse,
  type AdminSubscriptionLifecycleResponse,
  type AdminSubscriptionPathParams,
  type ListAdminSubscriptionsQuery,
  type ListAdminSubscriptionsResponse,
  type RetryPurchaseFulfillmentRequest,
  type RetryPurchaseFulfillmentResponse,
} from "./contracts";

/** Backend query names (PascalCase, bound by ASP.NET `[FromQuery]`). */
export function adminSubscriptionsQueryParams(
  query: ListAdminSubscriptionsQuery,
) {
  return {
    AllocationSource: query.allocationSource,
    AutoRenew: query.autoRenew,
    BillingAccountId: query.billingAccountId,
    BillingAccountOwnerType: query.billingAccountOwnerType,
    CancelAtPeriodEnd: query.cancelAtPeriodEnd,
    CreatedFromUtc: query.createdFromUtc,
    CreatedToUtc: query.createdToUtc,
    CurrentPeriodFromUtc: query.currentPeriodFromUtc,
    CurrentPeriodToUtc: query.currentPeriodToUtc,
    Cursor: query.cursor,
    Limit: query.limit,
    PlanId: query.planId,
    StakeholderId: query.stakeholderId,
    Status: query.status,
    TenantId: query.tenantId,
  };
}

export const listAdminSubscriptions = (
  client: ApiTransport,
  query: ListAdminSubscriptionsQuery = {},
  options?: ApiOperationOptions,
) =>
  client.request<ListAdminSubscriptionsResponse>({
    ...operations.list,
    ...options,
    query: adminSubscriptionsQueryParams(query),
  });

export const getAdminSubscription = (
  client: ApiTransport,
  pathParams: AdminSubscriptionPathParams,
  query: AdminSubscriptionDetailQuery = {},
  options?: ApiOperationOptions,
) =>
  client.request<AdminSubscriptionDetailResponse>({
    ...operations.detail,
    ...options,
    pathParams,
    query: { HistoryLimit: query.historyLimit },
  });

export const cancelAdminSubscriptionImmediately = (
  client: ApiTransport,
  pathParams: AdminSubscriptionPathParams,
  request: AdminSubscriptionCancellationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<AdminSubscriptionLifecycleResponse>({
    ...operations.cancelImmediately,
    ...options,
    body: request,
    pathParams,
  });

export const cancelAdminSubscriptionAtPeriodEnd = (
  client: ApiTransport,
  pathParams: AdminSubscriptionPathParams,
  request: AdminSubscriptionCancellationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<AdminSubscriptionLifecycleResponse>({
    ...operations.cancelAtPeriodEnd,
    ...options,
    body: request,
    pathParams,
  });

export const retryAdminSubscriptionPurchaseFulfillment = (
  client: ApiTransport,
  pathParams: AdminSubscriptionPathParams,
  request: RetryPurchaseFulfillmentRequest,
  options?: ApiOperationOptions,
) =>
  client.request<RetryPurchaseFulfillmentResponse>({
    ...operations.retryPurchaseFulfillment,
    ...options,
    body: request,
    pathParams,
  });

/**
 * Allocates a complimentary subscription. `201` is a new allocation and
 * `200` an idempotent replay; pass `onResponse` to tell them apart.
 */
export const allocateAdminSubscription = (
  client: ApiTransport,
  request: AllocateAdminSubscriptionRequest,
  options?: ApiOperationOptions,
) =>
  client.request<AllocateAdminSubscriptionResponse>({
    ...operations.allocate,
    ...options,
    body: request,
  });

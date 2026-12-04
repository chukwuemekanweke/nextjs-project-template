import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  AdminSubscriptionCancellationRequest,
  AdminSubscriptionDetailQuery,
  AdminSubscriptionPathParams,
  ListAdminSubscriptionsQuery,
  RetryPurchaseFulfillmentRequest,
} from "./contracts";
import {
  cancelAdminSubscriptionAtPeriodEnd,
  cancelAdminSubscriptionImmediately,
  getAdminSubscription,
  listAdminSubscriptions,
  retryAdminSubscriptionPurchaseFulfillment,
} from "./operations";

export function createAdminSubscriptionsClient(transport: ApiTransport) {
  return {
    list: (
      query?: ListAdminSubscriptionsQuery,
      options?: ApiOperationOptions,
    ) => listAdminSubscriptions(transport, query, options),
    detail: (
      pathParams: AdminSubscriptionPathParams,
      query?: AdminSubscriptionDetailQuery,
      options?: ApiOperationOptions,
    ) => getAdminSubscription(transport, pathParams, query, options),
    cancelImmediately: (
      pathParams: AdminSubscriptionPathParams,
      request: AdminSubscriptionCancellationRequest,
      options?: ApiOperationOptions,
    ) =>
      cancelAdminSubscriptionImmediately(
        transport,
        pathParams,
        request,
        options,
      ),
    cancelAtPeriodEnd: (
      pathParams: AdminSubscriptionPathParams,
      request: AdminSubscriptionCancellationRequest,
      options?: ApiOperationOptions,
    ) =>
      cancelAdminSubscriptionAtPeriodEnd(
        transport,
        pathParams,
        request,
        options,
      ),
    retryPurchaseFulfillment: (
      pathParams: AdminSubscriptionPathParams,
      request: RetryPurchaseFulfillmentRequest,
      options?: ApiOperationOptions,
    ) =>
      retryAdminSubscriptionPurchaseFulfillment(
        transport,
        pathParams,
        request,
        options,
      ),
  };
}

export type AdminSubscriptionsClient = ReturnType<
  typeof createAdminSubscriptionsClient
>;

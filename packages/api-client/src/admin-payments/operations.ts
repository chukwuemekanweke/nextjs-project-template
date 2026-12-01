import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminPaymentsOperations,
  type AdminPaymentDetailPath,
  type AdminPaymentDetailQuery,
  type AdminPaymentDetailResponse,
  type AdminPaymentProviderResponse,
  type AdminPaymentsListRequest,
  type AdminPaymentsListResponse,
} from "./contracts";

export const listAdminPayments = (
  transport: ApiTransport,
  query: AdminPaymentsListRequest = {},
  options?: ApiOperationOptions,
) =>
  transport.request<AdminPaymentsListResponse>({
    ...adminPaymentsOperations.list,
    ...options,
    query: {
      TenantId: query.tenantId,
      StakeholderId: query.stakeholderId,
      PaymentProviderId: query.paymentProviderId,
      CurrencyId: query.currencyId,
      PaymentIntent: query.paymentIntent,
      PaymentStatus: query.paymentStatus,
      PaymentMethodType: query.paymentMethodType,
      CreatedFromUtc: query.createdFromUtc,
      CreatedToUtc: query.createdToUtc,
      Search: query.search,
      Cursor: query.cursor,
      Limit: query.limit,
    },
  });

export const getAdminPaymentDetail = (
  transport: ApiTransport,
  pathParams: AdminPaymentDetailPath,
  query: AdminPaymentDetailQuery = {},
  options?: ApiOperationOptions,
) =>
  transport.request<AdminPaymentDetailResponse>({
    ...adminPaymentsOperations.detail,
    ...options,
    pathParams,
    query: { WebhookHistoryLimit: query.webhookHistoryLimit },
  });

export const listAdminPaymentProviders = (
  transport: ApiTransport,
  options?: ApiOperationOptions,
) =>
  transport.request<AdminPaymentProviderResponse[]>({
    ...adminPaymentsOperations.providers,
    ...options,
  });

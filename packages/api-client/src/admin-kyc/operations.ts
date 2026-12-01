import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminKycOperations,
  type AdminKycDetail,
  type AdminKycListPage,
  type AdminKycListQuery,
  type AdminKycPathParams,
  type AdminKycSummary,
  type AdminKycSummaryQuery,
} from "./contracts";

const listQuery = (query: AdminKycListQuery) => ({
  Cursor: query.cursor,
  Limit: query.limit,
  ProviderKey: query.providerKey,
  ProviderReference: query.providerReference,
  ProviderStatus: query.providerStatus,
  Search: query.search,
  StakeholderId: query.stakeholderId,
  StartedFromUtc: query.startedFromUtc,
  StartedToUtc: query.startedToUtc,
  Status: query.status,
  TenantId: query.tenantId,
});

export const listAdminKyc = (
  client: ApiTransport,
  query: AdminKycListQuery = {},
  options?: ApiOperationOptions,
) =>
  client.request<AdminKycListPage>({
    ...adminKycOperations.list,
    ...options,
    query: listQuery(query),
  });
export const getAdminKycSummary = (
  client: ApiTransport,
  query: AdminKycSummaryQuery = {},
  options?: ApiOperationOptions,
) =>
  client.request<AdminKycSummary>({
    ...adminKycOperations.summary,
    ...options,
    query: { ProviderKey: query.providerKey, TenantId: query.tenantId },
  });
export const getAdminKycDetail = (
  client: ApiTransport,
  pathParams: AdminKycPathParams,
  options?: ApiOperationOptions,
) =>
  client.request<AdminKycDetail>({
    ...adminKycOperations.detail,
    ...options,
    pathParams,
  });

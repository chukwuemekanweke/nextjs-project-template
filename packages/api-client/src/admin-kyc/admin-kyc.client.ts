import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  AdminKycListQuery,
  AdminKycPathParams,
  AdminKycSummaryQuery,
} from "./contracts";
import {
  getAdminKycDetail,
  getAdminKycSummary,
  listAdminKyc,
} from "./operations";
export function createAdminKycClient(transport: ApiTransport) {
  return {
    list: (query?: AdminKycListQuery, options?: ApiOperationOptions) =>
      listAdminKyc(transport, query, options),
    summary: (query?: AdminKycSummaryQuery, options?: ApiOperationOptions) =>
      getAdminKycSummary(transport, query, options),
    detail: (params: AdminKycPathParams, options?: ApiOperationOptions) =>
      getAdminKycDetail(transport, params, options),
  };
}
export type AdminKycClient = ReturnType<typeof createAdminKycClient>;

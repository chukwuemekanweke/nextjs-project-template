import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  AdminPaymentDetailPath,
  AdminPaymentDetailQuery,
  AdminPaymentsListRequest,
} from "./contracts";
import {
  getAdminPaymentDetail,
  listAdminPaymentProviders,
  listAdminPayments,
} from "./operations";

export function createAdminPaymentsClient(transport: ApiTransport) {
  return {
    list: (query?: AdminPaymentsListRequest, options?: ApiOperationOptions) =>
      listAdminPayments(transport, query, options),
    detail: (
      path: AdminPaymentDetailPath,
      query?: AdminPaymentDetailQuery,
      options?: ApiOperationOptions,
    ) => getAdminPaymentDetail(transport, path, query, options),
    providers: (options?: ApiOperationOptions) =>
      listAdminPaymentProviders(transport, options),
  };
}

export type AdminPaymentsClient = ReturnType<typeof createAdminPaymentsClient>;

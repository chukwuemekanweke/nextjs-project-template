import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  AdminInvoiceDetailPath,
  AdminInvoicesListRequest,
  AdminReceiptDetailPath,
  AdminReceiptsListRequest,
} from "./contracts";
import {
  getAdminInvoiceDetail,
  getAdminReceiptDetail,
  listAdminInvoices,
  listAdminReceipts,
} from "./operations";

export function createAdminFinancialDocumentsClient(transport: ApiTransport) {
  return {
    listInvoices: (
      query?: AdminInvoicesListRequest,
      options?: ApiOperationOptions,
    ) => listAdminInvoices(transport, query, options),
    invoiceDetail: (
      path: AdminInvoiceDetailPath,
      options?: ApiOperationOptions,
    ) => getAdminInvoiceDetail(transport, path, options),
    listReceipts: (
      query?: AdminReceiptsListRequest,
      options?: ApiOperationOptions,
    ) => listAdminReceipts(transport, query, options),
    receiptDetail: (
      path: AdminReceiptDetailPath,
      options?: ApiOperationOptions,
    ) => getAdminReceiptDetail(transport, path, options),
  };
}

export type AdminFinancialDocumentsClient = ReturnType<
  typeof createAdminFinancialDocumentsClient
>;

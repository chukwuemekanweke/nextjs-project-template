import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  CustomerInvoiceDetailPath,
  CustomerInvoicesListQuery,
  CustomerReceiptDetailPath,
  CustomerReceiptsListQuery,
} from "./contracts";
import {
  getCustomerInvoiceDetail,
  getCustomerReceiptDetail,
  listCustomerInvoices,
  listCustomerReceipts,
} from "./operations";

export function createFinancialDocumentsClient(transport: ApiTransport) {
  return {
    listInvoices: (
      query: CustomerInvoicesListQuery,
      options?: ApiOperationOptions,
    ) => listCustomerInvoices(transport, query, options),
    invoiceDetail: (
      path: CustomerInvoiceDetailPath,
      options?: ApiOperationOptions,
    ) => getCustomerInvoiceDetail(transport, path, options),
    listReceipts: (
      query: CustomerReceiptsListQuery,
      options?: ApiOperationOptions,
    ) => listCustomerReceipts(transport, query, options),
    receiptDetail: (
      path: CustomerReceiptDetailPath,
      options?: ApiOperationOptions,
    ) => getCustomerReceiptDetail(transport, path, options),
  };
}

export type FinancialDocumentsClient = ReturnType<
  typeof createFinancialDocumentsClient
>;

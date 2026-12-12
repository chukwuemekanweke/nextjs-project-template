import type {
  AdminInvoicesListQuery,
  AdminReceiptsListQuery,
} from "@template/api-client/admin-financial-documents";

/*
 * List keys carry every filter, sort and limit; the continuation cursor is
 * the infinite query's page parameter, never part of the key.
 */
export const adminFinancialDocumentsKeys = {
  all: ["admin-financial-documents"] as const,
  invoices: () => [...adminFinancialDocumentsKeys.all, "invoices"] as const,
  invoiceList: (query: AdminInvoicesListQuery) =>
    [...adminFinancialDocumentsKeys.invoices(), "list", query] as const,
  invoiceDetail: (invoiceId: string) =>
    [...adminFinancialDocumentsKeys.invoices(), "detail", invoiceId] as const,
  receipts: () => [...adminFinancialDocumentsKeys.all, "receipts"] as const,
  receiptList: (query: AdminReceiptsListQuery) =>
    [...adminFinancialDocumentsKeys.receipts(), "list", query] as const,
  receiptDetail: (receiptId: string) =>
    [...adminFinancialDocumentsKeys.receipts(), "detail", receiptId] as const,
};

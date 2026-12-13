import type {
  BillingAccountOwnerType,
  CustomerInvoicesListQuery,
  CustomerReceiptsListQuery,
} from "@template/api-client/financial-documents";

export const financialDocumentsKeys = {
  all: ["financial-documents"] as const,
  owner: (ownerType: BillingAccountOwnerType) =>
    [...financialDocumentsKeys.all, "owner", ownerType] as const,
  invoices: (ownerType: BillingAccountOwnerType) =>
    [...financialDocumentsKeys.owner(ownerType), "invoices"] as const,
  invoiceList: (query: CustomerInvoicesListQuery) =>
    [
      ...financialDocumentsKeys.invoices(query.billingAccountOwnerType),
      "list",
      query,
    ] as const,
  invoiceDetail: (ownerType: BillingAccountOwnerType, invoiceId: string) =>
    [
      ...financialDocumentsKeys.invoices(ownerType),
      "detail",
      invoiceId,
    ] as const,
  receipts: (ownerType: BillingAccountOwnerType) =>
    [...financialDocumentsKeys.owner(ownerType), "receipts"] as const,
  receiptList: (query: CustomerReceiptsListQuery) =>
    [
      ...financialDocumentsKeys.receipts(query.billingAccountOwnerType),
      "list",
      query,
    ] as const,
  receiptDetail: (ownerType: BillingAccountOwnerType, receiptId: string) =>
    [
      ...financialDocumentsKeys.receipts(ownerType),
      "detail",
      receiptId,
    ] as const,
};

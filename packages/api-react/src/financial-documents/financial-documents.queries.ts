import {
  financialDocumentsOperations,
  type BillingAccountOwnerType,
  type CustomerInvoicesListQuery,
  type CustomerReceiptsListQuery,
  type FinancialDocumentsClient,
} from "@template/api-client/financial-documents";
import { keepPreviousData, skipToken } from "@tanstack/react-query";
import { isUuid } from "../admin-payments/admin-payments.queries";
import { getQueryOptions } from "../query-client/get-query-options";
import { financialDocumentsKeys } from "./financial-documents.keys";

export const isFinancialDocumentId = (
  value: string | null | undefined,
): value is string => typeof value === "string" && isUuid(value);

export const customerInvoicesListQueryOptions = (
  client: FinancialDocumentsClient,
  query: CustomerInvoicesListQuery,
) =>
  getQueryOptions(financialDocumentsOperations.listInvoices, {
    placeholderData: keepPreviousData,
    queryKey: financialDocumentsKeys.invoiceList(query),
    queryFn: ({ signal }) => client.listInvoices(query, { signal }),
  });

export const customerReceiptsListQueryOptions = (
  client: FinancialDocumentsClient,
  query: CustomerReceiptsListQuery,
) =>
  getQueryOptions(financialDocumentsOperations.listReceipts, {
    placeholderData: keepPreviousData,
    queryKey: financialDocumentsKeys.receiptList(query),
    queryFn: ({ signal }) => client.listReceipts(query, { signal }),
  });

export const customerInvoiceDetailQueryOptions = (
  client: FinancialDocumentsClient,
  ownerType: BillingAccountOwnerType,
  invoiceId: string,
) =>
  getQueryOptions(financialDocumentsOperations.invoiceDetail, {
    enabled: isFinancialDocumentId(invoiceId),
    queryKey: financialDocumentsKeys.invoiceDetail(ownerType, invoiceId),
    queryFn: isFinancialDocumentId(invoiceId)
      ? ({ signal }) => client.invoiceDetail({ invoiceId }, { signal })
      : skipToken,
  });

export const customerReceiptDetailQueryOptions = (
  client: FinancialDocumentsClient,
  ownerType: BillingAccountOwnerType,
  receiptId: string,
) =>
  getQueryOptions(financialDocumentsOperations.receiptDetail, {
    enabled: isFinancialDocumentId(receiptId),
    queryKey: financialDocumentsKeys.receiptDetail(ownerType, receiptId),
    queryFn: isFinancialDocumentId(receiptId)
      ? ({ signal }) => client.receiptDetail({ receiptId }, { signal })
      : skipToken,
  });

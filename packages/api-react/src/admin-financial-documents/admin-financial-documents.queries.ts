import {
  adminFinancialDocumentsOperations,
  type AdminFinancialDocumentsClient,
  type AdminInvoicesListQuery,
  type AdminReceiptsListQuery,
} from "@template/api-client/admin-financial-documents";
import { skipToken } from "@tanstack/react-query";
import { isUuid } from "../admin-payments/admin-payments.queries";
import { getInfiniteQueryOptions } from "../query-client/get-infinite-query-options";
import { getQueryOptions } from "../query-client/get-query-options";
import { adminFinancialDocumentsKeys } from "./admin-financial-documents.keys";

/** True for a well-formed document id; anything else is never requested. */
export const isFinancialDocumentId = (
  value: string | null | undefined,
): value is string => typeof value === "string" && isUuid(value);

export const adminInvoicesListQueryOptions = (
  client: AdminFinancialDocumentsClient,
  query: AdminInvoicesListQuery,
) =>
  getInfiniteQueryOptions(adminFinancialDocumentsOperations.listInvoices, {
    initialPageParam: undefined as string | undefined,
    queryKey: adminFinancialDocumentsKeys.invoiceList(query),
    queryFn: ({ pageParam, signal }) =>
      client.listInvoices({ ...query, cursor: pageParam }, { signal }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

export const adminReceiptsListQueryOptions = (
  client: AdminFinancialDocumentsClient,
  query: AdminReceiptsListQuery,
) =>
  getInfiniteQueryOptions(adminFinancialDocumentsOperations.listReceipts, {
    initialPageParam: undefined as string | undefined,
    queryKey: adminFinancialDocumentsKeys.receiptList(query),
    queryFn: ({ pageParam, signal }) =>
      client.listReceipts({ ...query, cursor: pageParam }, { signal }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

/*
 * Detail reads use `skipToken` for a malformed id, so neither a mount nor
 * an explicit `refetch()` can send a request for it.
 */
export const adminInvoiceDetailQueryOptions = (
  client: AdminFinancialDocumentsClient,
  invoiceId: string,
) =>
  getQueryOptions(adminFinancialDocumentsOperations.invoiceDetail, {
    enabled: isFinancialDocumentId(invoiceId),
    queryKey: adminFinancialDocumentsKeys.invoiceDetail(invoiceId),
    queryFn: isFinancialDocumentId(invoiceId)
      ? ({ signal }) => client.invoiceDetail({ invoiceId }, { signal })
      : skipToken,
  });

/**
 * A receipt by its own id. Dependent reads pass the id only once it is
 * known (for example an invoice's `receipt.id`); `null`, `undefined`, empty
 * or malformed ids keep the query idle.
 */
export const adminReceiptDetailQueryOptions = (
  client: AdminFinancialDocumentsClient,
  receiptId: string | null | undefined,
) =>
  getQueryOptions(adminFinancialDocumentsOperations.receiptDetail, {
    enabled: isFinancialDocumentId(receiptId),
    queryKey: adminFinancialDocumentsKeys.receiptDetail(receiptId ?? ""),
    queryFn: isFinancialDocumentId(receiptId)
      ? ({ signal }) => client.receiptDetail({ receiptId }, { signal })
      : skipToken,
  });

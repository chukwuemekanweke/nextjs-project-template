import {
  financialDocumentsOperations,
  type BillingAccountOwnerType,
  type CustomerInvoicesListQuery,
  type CustomerInvoiceDetailResponse,
  type CustomerReceiptsListQuery,
  type FinancialDocumentsClient,
} from "@template/api-client/financial-documents";
import { keepPreviousData, skipToken } from "@tanstack/react-query";
import { getQueryOptions } from "../query-client/get-query-options";
import { isUuid } from "../utils/uuid";
import { financialDocumentsKeys } from "./financial-documents.keys";

export const isFinancialDocumentId = (
  value: string | null | undefined,
): value is string => typeof value === "string" && isUuid(value);

export type InvoiceDetailPollingPolicy = Readonly<{
  intervalMs: number;
  maxPolls: number;
}>;

export const defaultInvoiceDetailPollingPolicy: InvoiceDetailPollingPolicy =
  Object.freeze({ intervalMs: 3_000, maxPolls: 20 });

type InvoiceDetailState = Readonly<{
  data?: {
    payment: Pick<CustomerInvoiceDetailResponse["payment"], "availability">;
  };
  dataUpdateCount: number;
  status: "pending" | "error" | "success";
}>;

/** Poll only backend-declared processing states, with a client-side bound. */
export function nextInvoiceDetailPoll(
  state: InvoiceDetailState,
  policy: InvoiceDetailPollingPolicy = defaultInvoiceDetailPollingPolicy,
): number | false {
  if (state.status === "error") return false;
  const availability = state.data?.payment.availability;
  if (
    availability !== "PaymentInProgress" &&
    availability !== "SettlementPending"
  ) {
    return false;
  }
  return state.dataUpdateCount < policy.maxPolls ? policy.intervalMs : false;
}

export const customerInvoicesListQueryOptions = (
  client: FinancialDocumentsClient,
  query: CustomerInvoicesListQuery,
  enabled = true,
) =>
  getQueryOptions(financialDocumentsOperations.listInvoices, {
    enabled,
    placeholderData: keepPreviousData,
    queryKey: financialDocumentsKeys.invoiceList(query),
    queryFn: ({ signal }) => client.listInvoices(query, { signal }),
  });

export const customerReceiptsListQueryOptions = (
  client: FinancialDocumentsClient,
  query: CustomerReceiptsListQuery,
  enabled = true,
) =>
  getQueryOptions(financialDocumentsOperations.listReceipts, {
    enabled,
    placeholderData: keepPreviousData,
    queryKey: financialDocumentsKeys.receiptList(query),
    queryFn: ({ signal }) => client.listReceipts(query, { signal }),
  });

export const customerInvoiceDetailQueryOptions = (
  client: FinancialDocumentsClient,
  ownerType: BillingAccountOwnerType,
  invoiceId: string,
  policy: InvoiceDetailPollingPolicy = defaultInvoiceDetailPollingPolicy,
) =>
  getQueryOptions(financialDocumentsOperations.invoiceDetail, {
    enabled: isFinancialDocumentId(invoiceId),
    queryKey: financialDocumentsKeys.invoiceDetail(ownerType, invoiceId),
    queryFn: isFinancialDocumentId(invoiceId)
      ? ({ signal }) => client.invoiceDetail({ invoiceId }, { signal })
      : skipToken,
    refetchInterval: (query) => nextInvoiceDetailPoll(query.state, policy),
    refetchIntervalInBackground: false,
    staleTime: 0,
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

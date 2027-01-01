"use client";

import type {
  BillingAccountOwnerType,
  CustomerInvoicesListQuery,
  CustomerReceiptsListQuery,
} from "@template/api-client/financial-documents";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  customerInvoiceDetailQueryOptions,
  customerInvoicesListQueryOptions,
  customerReceiptDetailQueryOptions,
  customerReceiptsListQueryOptions,
} from "./financial-documents.queries";

export const useCustomerInvoicesList = (
  query: CustomerInvoicesListQuery,
  enabled = true,
) =>
  useQuery(
    customerInvoicesListQueryOptions(
      useApiClient().financialDocuments,
      query,
      enabled,
    ),
  );

export const useCustomerInvoiceDetail = (
  ownerType: BillingAccountOwnerType,
  invoiceId: string,
) =>
  useQuery(
    customerInvoiceDetailQueryOptions(
      useApiClient().financialDocuments,
      ownerType,
      invoiceId,
    ),
  );

export const useCustomerReceiptsList = (
  query: CustomerReceiptsListQuery,
  enabled = true,
) =>
  useQuery(
    customerReceiptsListQueryOptions(
      useApiClient().financialDocuments,
      query,
      enabled,
    ),
  );

export const useCustomerReceiptDetail = (
  ownerType: BillingAccountOwnerType,
  receiptId: string,
) =>
  useQuery(
    customerReceiptDetailQueryOptions(
      useApiClient().financialDocuments,
      ownerType,
      receiptId,
    ),
  );

export function useCustomerPdfRequest() {
  const client = useApiClient().financialDocuments;
  return useMutation({
    retry: false,
    gcTime: 0,
    networkMode: "always",
    mutationFn: ({
      kind,
      id,
      key,
      signal,
    }: {
      kind: "invoice" | "receipt";
      id: string;
      key: string;
      signal: AbortSignal;
    }) =>
      kind === "invoice"
        ? client.requestInvoicePdf({ invoiceId: id }, key, { signal })
        : client.requestReceiptPdf({ receiptId: id }, key, { signal }),
  });
}

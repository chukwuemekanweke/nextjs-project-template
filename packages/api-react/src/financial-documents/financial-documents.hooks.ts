"use client";

import type {
  BillingAccountOwnerType,
  CustomerInvoicesListQuery,
  CustomerReceiptsListQuery,
} from "@template/api-client/financial-documents";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  customerInvoiceDetailQueryOptions,
  customerInvoicesListQueryOptions,
  customerReceiptDetailQueryOptions,
  customerReceiptsListQueryOptions,
} from "./financial-documents.queries";

export const useCustomerInvoicesList = (query: CustomerInvoicesListQuery) =>
  useQuery(
    customerInvoicesListQueryOptions(useApiClient().financialDocuments, query),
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

export const useCustomerReceiptsList = (query: CustomerReceiptsListQuery) =>
  useQuery(
    customerReceiptsListQueryOptions(useApiClient().financialDocuments, query),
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

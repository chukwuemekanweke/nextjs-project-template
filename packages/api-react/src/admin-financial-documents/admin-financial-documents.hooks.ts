"use client";

import type {
  AdminInvoicesListQuery,
  AdminReceiptsListQuery,
} from "@template/api-client/admin-financial-documents";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useApiClient } from "../query-client/api-provider";
import {
  adminInvoiceDetailQueryOptions,
  adminInvoicesListQueryOptions,
  adminReceiptDetailQueryOptions,
  adminReceiptsListQueryOptions,
} from "./admin-financial-documents.queries";

export const useAdminInvoicesList = (query: AdminInvoicesListQuery) =>
  useInfiniteQuery(
    adminInvoicesListQueryOptions(
      useApiClient().adminFinancialDocuments,
      query,
    ),
  );

export const useAdminInvoiceDetail = (invoiceId: string) =>
  useQuery(
    adminInvoiceDetailQueryOptions(
      useApiClient().adminFinancialDocuments,
      invoiceId,
    ),
  );

export const useAdminReceiptsList = (query: AdminReceiptsListQuery) =>
  useInfiniteQuery(
    adminReceiptsListQueryOptions(
      useApiClient().adminFinancialDocuments,
      query,
    ),
  );

/** Idle until `receiptId` is a valid id (dependent reads). */
export const useAdminReceiptDetail = (receiptId: string | null | undefined) =>
  useQuery(
    adminReceiptDetailQueryOptions(
      useApiClient().adminFinancialDocuments,
      receiptId,
    ),
  );

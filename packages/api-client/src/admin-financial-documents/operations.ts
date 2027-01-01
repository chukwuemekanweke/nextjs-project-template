import { requestPdf } from "../shared/request-pdf";
import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminFinancialDocumentsOperations,
  type AdminInvoiceDetailPath,
  type AdminInvoiceDetailResponse,
  type AdminInvoicesListRequest,
  type AdminInvoicesListResponse,
  type AdminReceiptDetailPath,
  type AdminReceiptDetailResponse,
  type AdminReceiptsListRequest,
  type AdminReceiptsListResponse,
} from "./contracts";

export const listAdminInvoices = (
  transport: ApiTransport,
  query: AdminInvoicesListRequest = {},
  options?: ApiOperationOptions,
) =>
  transport.request<AdminInvoicesListResponse>({
    ...adminFinancialDocumentsOperations.listInvoices,
    ...options,
    query: {
      Status: query.status,
      Overdue: query.overdue,
      Number: query.number,
      TenantId: query.tenantId,
      BillingAccountId: query.billingAccountId,
      StakeholderId: query.stakeholderId,
      Customer: query.customer,
      SourceType: query.sourceType,
      CurrencyCode: query.currencyCode,
      IssuedFromUtc: query.issuedFromUtc,
      IssuedToUtc: query.issuedToUtc,
      DueFromUtc: query.dueFromUtc,
      DueToUtc: query.dueToUtc,
      PaidFromUtc: query.paidFromUtc,
      PaidToUtc: query.paidToUtc,
      SortBy: query.sortBy,
      SortDirection: query.sortDirection,
      Cursor: query.cursor,
      Limit: query.limit,
    },
  });

export const getAdminInvoiceDetail = (
  transport: ApiTransport,
  pathParams: AdminInvoiceDetailPath,
  options?: ApiOperationOptions,
) =>
  transport.request<AdminInvoiceDetailResponse>({
    ...adminFinancialDocumentsOperations.invoiceDetail,
    ...options,
    pathParams,
  });

export const listAdminReceipts = (
  transport: ApiTransport,
  query: AdminReceiptsListRequest = {},
  options?: ApiOperationOptions,
) =>
  transport.request<AdminReceiptsListResponse>({
    ...adminFinancialDocumentsOperations.listReceipts,
    ...options,
    query: {
      Number: query.number,
      TenantId: query.tenantId,
      BillingAccountId: query.billingAccountId,
      StakeholderId: query.stakeholderId,
      Customer: query.customer,
      Source: query.source,
      CurrencyCode: query.currencyCode,
      IssuedFromUtc: query.issuedFromUtc,
      IssuedToUtc: query.issuedToUtc,
      PaidFromUtc: query.paidFromUtc,
      PaidToUtc: query.paidToUtc,
      SortBy: query.sortBy,
      SortDirection: query.sortDirection,
      Cursor: query.cursor,
      Limit: query.limit,
    },
  });

export const getAdminReceiptDetail = (
  transport: ApiTransport,
  pathParams: AdminReceiptDetailPath,
  options?: ApiOperationOptions,
) =>
  transport.request<AdminReceiptDetailResponse>({
    ...adminFinancialDocumentsOperations.receiptDetail,
    ...options,
    pathParams,
  });

export const requestAdminInvoicePdf = (
  transport: ApiTransport,
  path: AdminInvoiceDetailPath,
  key: string,
  options?: ApiOperationOptions,
) =>
  requestPdf(
    transport,
    adminFinancialDocumentsOperations.requestInvoicePdf,
    path,
    key,
    options,
  );

export const requestAdminReceiptPdf = (
  transport: ApiTransport,
  path: AdminReceiptDetailPath,
  key: string,
  options?: ApiOperationOptions,
) =>
  requestPdf(
    transport,
    adminFinancialDocumentsOperations.requestReceiptPdf,
    path,
    key,
    options,
  );

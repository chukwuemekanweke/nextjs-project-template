import { requestPdf } from "../shared/request-pdf";
import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  financialDocumentsOperations,
  type CustomerInvoiceDetailPath,
  type CustomerInvoiceDetailResponse,
  type CustomerInvoicesListQuery,
  type CustomerInvoicesListResponse,
  type CustomerReceiptDetailPath,
  type CustomerReceiptDetailResponse,
  type CustomerReceiptsListQuery,
  type CustomerReceiptsListResponse,
} from "./contracts";

export const listCustomerInvoices = (
  transport: ApiTransport,
  query: CustomerInvoicesListQuery,
  options?: ApiOperationOptions,
) =>
  transport.request<CustomerInvoicesListResponse>({
    ...financialDocumentsOperations.listInvoices,
    ...options,
    query: {
      BillingAccountOwnerType: query.billingAccountOwnerType,
      Status: query.status,
      IssuedFromUtc: query.issuedFromUtc,
      IssuedToUtc: query.issuedToUtc,
      Cursor: query.cursor,
      Limit: query.limit,
    },
  });

export const getCustomerInvoiceDetail = (
  transport: ApiTransport,
  pathParams: CustomerInvoiceDetailPath,
  options?: ApiOperationOptions,
) =>
  transport.request<CustomerInvoiceDetailResponse>({
    ...financialDocumentsOperations.invoiceDetail,
    ...options,
    pathParams,
  });

export const listCustomerReceipts = (
  transport: ApiTransport,
  query: CustomerReceiptsListQuery,
  options?: ApiOperationOptions,
) =>
  transport.request<CustomerReceiptsListResponse>({
    ...financialDocumentsOperations.listReceipts,
    ...options,
    query: {
      BillingAccountOwnerType: query.billingAccountOwnerType,
      Source: query.source,
      IssuedFromUtc: query.issuedFromUtc,
      IssuedToUtc: query.issuedToUtc,
      Cursor: query.cursor,
      Limit: query.limit,
    },
  });

export const getCustomerReceiptDetail = (
  transport: ApiTransport,
  pathParams: CustomerReceiptDetailPath,
  options?: ApiOperationOptions,
) =>
  transport.request<CustomerReceiptDetailResponse>({
    ...financialDocumentsOperations.receiptDetail,
    ...options,
    pathParams,
  });

export const requestCustomerInvoicePdf = (
  transport: ApiTransport,
  path: CustomerInvoiceDetailPath,
  key: string,
  options?: ApiOperationOptions,
) =>
  requestPdf(
    transport,
    financialDocumentsOperations.requestInvoicePdf,
    path,
    key,
    options,
  );

export const requestCustomerReceiptPdf = (
  transport: ApiTransport,
  path: CustomerReceiptDetailPath,
  key: string,
  options?: ApiOperationOptions,
) =>
  requestPdf(
    transport,
    financialDocumentsOperations.requestReceiptPdf,
    path,
    key,
    options,
  );

import type {
  BillingAccountOwnerType,
  DocumentPartyResponse,
  FinancialDocumentReferenceResponse,
  FinancialDocumentSubscriptionResponse,
  InvoiceBreakdownResponse,
  InvoiceDisplayStatus,
  InvoiceLineResponse,
  InvoicePaymentResponse,
  InvoiceSourceType,
  InvoiceStatus,
  ReceiptSource,
  TaxBreakdownResponse,
} from "../shared/financial-document-contracts";

export {
  invoiceDisplayStatuses,
  invoicePaymentAvailabilities,
  invoiceSourceTypes,
  invoiceStatuses,
  receiptSources,
} from "../shared/financial-document-contracts";
export type {
  BillingAccountOwnerType,
  DocumentPartyResponse,
  FinancialDocumentReferenceResponse,
  FinancialDocumentSubscriptionResponse,
  InvoiceAutomaticCollectionResponse,
  InvoiceBreakdownResponse,
  InvoiceDisplayStatus,
  InvoiceLineResponse,
  InvoicePaymentAvailability,
  InvoicePaymentResponse,
  InvoiceSourceType,
  InvoiceStatus,
  ReceiptSource,
  TaxBreakdownResponse,
} from "../shared/financial-document-contracts";

/*
 * Administrative invoice and receipt reads (backend PR #114, decimal money
 * PR #115, cursor pagination PR #116). All four operations require
 * `financial-documents.read`; `tenantId` narrows results but never grants
 * access. Amounts are actual decimal currency amounts (`number | string`,
 * never minor units). Invoices and receipts are independent records: a
 * receipt can exist without an invoice (wallet top-up, or while invoice
 * issuance is still pending), and a paid invoice can exist before its
 * receipt is issued.
 */

/**
 * Persisted invoice lifecycle status (`status`), mirroring the backend
 * `InvoiceStatus` enum, which can record `Overdue` explicitly. Responses
 * keep `| string`, so a value outside this list is still read safely.
 */
export const invoiceSortFields = [
  "IssuedAt",
  "DueAt",
  "PaidAt",
  "Total",
  "Number",
] as const;
export type InvoiceSortField = (typeof invoiceSortFields)[number];

export const receiptSortFields = [
  "IssuedAt",
  "PaidAt",
  "Amount",
  "Number",
] as const;
export type ReceiptSortField = (typeof receiptSortFields)[number];

export const financialDocumentSortDirections = [
  "Ascending",
  "Descending",
] as const;
export type FinancialDocumentSortDirection =
  (typeof financialDocumentSortDirections)[number];

/** Backend list defaults and validator limits. */
export const financialDocumentListDefaultLimit = 20;
export const financialDocumentListMaxLimit = 100;
export const financialDocumentNumberMaxLength = 50;
export const financialDocumentCustomerMaxLength = 200;

/*
 * List filters. Date ranges are half-open UTC intervals `[from, to)`.
 * Drafts are listed only when `status` is `Draft`. `number` and `customer`
 * are case-insensitive "contains" matches. Default sort: `IssuedAt`
 * descending. A cursor is valid only for the sort it was issued for.
 */
export type AdminInvoicesListQuery = {
  status?: InvoiceDisplayStatus;
  overdue?: boolean;
  number?: string;
  tenantId?: string;
  billingAccountId?: string;
  stakeholderId?: string;
  customer?: string;
  sourceType?: InvoiceSourceType;
  currencyCode?: string;
  issuedFromUtc?: string;
  issuedToUtc?: string;
  dueFromUtc?: string;
  dueToUtc?: string;
  paidFromUtc?: string;
  paidToUtc?: string;
  sortBy?: InvoiceSortField;
  sortDirection?: FinancialDocumentSortDirection;
  limit?: number;
};

export type AdminInvoicesListRequest = AdminInvoicesListQuery & {
  cursor?: string;
};

/** Receipts have no invoice-style status filter. */
export type AdminReceiptsListQuery = {
  number?: string;
  tenantId?: string;
  billingAccountId?: string;
  stakeholderId?: string;
  customer?: string;
  source?: ReceiptSource;
  currencyCode?: string;
  issuedFromUtc?: string;
  issuedToUtc?: string;
  /** Filters the verified payment instant. */
  paidFromUtc?: string;
  paidToUtc?: string;
  sortBy?: ReceiptSortField;
  sortDirection?: FinancialDocumentSortDirection;
  limit?: number;
};

export type AdminReceiptsListRequest = AdminReceiptsListQuery & {
  cursor?: string;
};

type Money = number | string;

/** A verified payment (administrative view). */
export type AdminFinancialDocumentPaymentResponse = {
  paymentTransactionId: string;
  providerName: string | null;
  methodType: string | null;
  merchantReference: string;
  providerReference: string | null;
  completedAtUtc: string | null;
};

export type AdminInvoiceSummaryResponse = {
  id: string;
  /** `null` only for drafts. */
  number: string | null;
  description: string | null;
  status: InvoiceStatus | string;
  displayStatus: InvoiceDisplayStatus | string;
  isOverdue: boolean;
  sourceType: InvoiceSourceType | string;
  tenantId: string;
  billingAccountId: string;
  billingAccountOwnerType: BillingAccountOwnerType | string;
  /** From the persisted recipient snapshot. */
  customerName: string | null;
  customerEmail: string | null;
  currencyCode: string;
  subtotal: Money;
  totalDiscount: Money;
  taxAmount: Money;
  total: Money;
  amountPaid: Money;
  amountDue: Money;
  issuedAtUtc: string | null;
  dueAtUtc: string | null;
  paidAtUtc: string | null;
  voidedAtUtc: string | null;
  payment: InvoicePaymentResponse;
  receipt: FinancialDocumentReferenceResponse | null;
  subscription: FinancialDocumentSubscriptionResponse | null;
};

export type AdminInvoicesListResponse = {
  items: AdminInvoiceSummaryResponse[];
  nextCursor: string | null;
};

export type AdminInvoiceDetailResponse = {
  id: string;
  number: string | null;
  description: string | null;
  status: InvoiceStatus | string;
  displayStatus: InvoiceDisplayStatus | string;
  isOverdue: boolean;
  sourceType: InvoiceSourceType | string;
  tenantId: string;
  billingAccountId: string;
  billingAccountOwnerType: BillingAccountOwnerType | string;
  billingAccountDisplayName: string;
  currencyCode: string;
  subtotal: Money;
  totalDiscount: Money;
  taxAmount: Money;
  total: Money;
  amountPaid: Money;
  amountDue: Money;
  createdAtUtc: string;
  issuedAtUtc: string | null;
  dueAtUtc: string | null;
  paidAtUtc: string | null;
  voidedAtUtc: string | null;
  lastStatusTransitionAtUtc: string | null;
  voidReason: string | null;
  voidedBy: string | null;
  documentVersion: number;
  /** `null` for a draft without finalized snapshots. */
  issuer: DocumentPartyResponse | null;
  recipient: DocumentPartyResponse | null;
  lines: InvoiceLineResponse[];
  taxBreakdown: TaxBreakdownResponse[];
  payment: InvoicePaymentResponse;
  sourcePaymentTransactionId: string | null;
  /** The verified payment that settled the invoice. */
  settlement: AdminFinancialDocumentPaymentResponse | null;
  receipt: FinancialDocumentReferenceResponse | null;
  subscription: FinancialDocumentSubscriptionResponse | null;
};

export type AdminReceiptSummaryResponse = {
  id: string;
  number: string;
  description: string;
  source: ReceiptSource | string;
  tenantId: string;
  billingAccountId: string;
  billingAccountOwnerType: BillingAccountOwnerType | string;
  customerName: string;
  customerEmail: string | null;
  currencyCode: string;
  amountReceived: Money;
  issuedAtUtc: string;
  paidAtUtc: string;
  payment: AdminFinancialDocumentPaymentResponse;
  invoice: FinancialDocumentReferenceResponse | null;
  subscription: FinancialDocumentSubscriptionResponse | null;
  walletTransactionId: string | null;
};

export type AdminReceiptsListResponse = {
  items: AdminReceiptSummaryResponse[];
  nextCursor: string | null;
};

export type AdminReceiptDetailResponse = {
  id: string;
  number: string;
  description: string;
  source: ReceiptSource | string;
  tenantId: string;
  billingAccountId: string;
  billingAccountOwnerType: BillingAccountOwnerType | string;
  billingAccountDisplayName: string;
  currencyCode: string;
  amountReceived: Money;
  issuedAtUtc: string;
  paidAtUtc: string;
  documentVersion: number;
  issuer: DocumentPartyResponse;
  recipient: DocumentPartyResponse;
  payment: AdminFinancialDocumentPaymentResponse;
  /** `null` for a wallet top-up, or until invoice issuance completes. */
  invoice: FinancialDocumentReferenceResponse | null;
  invoiceBreakdown: InvoiceBreakdownResponse | null;
  subscription: FinancialDocumentSubscriptionResponse | null;
  walletTransactionId: string | null;
};

export type AdminInvoiceDetailPath = { invoiceId: string };
export type AdminReceiptDetailPath = { receiptId: string };

export const adminFinancialDocumentsOperations = {
  requestReceiptPdf: {
    method: "POST",
    path: "/api/v1/admin/receipts/{receiptId}/export",
  },
  requestInvoicePdf: {
    method: "POST",
    path: "/api/v1/admin/invoices/{invoiceId}/export",
  },
  listInvoices: { method: "GET", path: "/api/v1/admin/invoices" },
  invoiceDetail: { method: "GET", path: "/api/v1/admin/invoices/{invoiceId}" },
  listReceipts: { method: "GET", path: "/api/v1/admin/receipts" },
  receiptDetail: { method: "GET", path: "/api/v1/admin/receipts/{receiptId}" },
} as const;

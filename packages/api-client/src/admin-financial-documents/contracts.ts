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
export const invoiceStatuses = [
  "Draft",
  "Issued",
  "Paid",
  "Overdue",
  "Void",
] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];

/**
 * Read-time presentation status (`displayStatus`), mirroring the backend
 * `InvoiceDisplayStatus` enum: the backend also reports an issued invoice
 * past its due date as `Overdue`. A separate concept from `InvoiceStatus`
 * even though the values currently coincide; presentation and the list
 * `status` filter use this one.
 */
export const invoiceDisplayStatuses = [
  "Draft",
  "Issued",
  "Overdue",
  "Paid",
  "Void",
] as const;
export type InvoiceDisplayStatus = (typeof invoiceDisplayStatuses)[number];

export const invoiceSourceTypes = [
  "SubscriptionPurchase",
  "SubscriptionRenewal",
  "ExternalBusinessOperation",
] as const;
export type InvoiceSourceType = (typeof invoiceSourceTypes)[number];

export const receiptSources = [
  "SubscriptionPurchase",
  "SubscriptionRenewal",
  "WalletTopUp",
] as const;
export type ReceiptSource = (typeof receiptSources)[number];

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

export type BillingAccountOwnerType = "Tenant" | "Stakeholder";

export const invoicePaymentAvailabilities = [
  "NotIssued",
  "Paid",
  "Void",
  "SettlementPending",
  "PaymentInProgress",
  "AutomaticCollection",
  "PaymentMethodRequired",
  "CollectionEnded",
  "NotSupported",
] as const;
export type InvoicePaymentAvailability =
  (typeof invoicePaymentAvailabilities)[number];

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

/** Issuer or recipient exactly as snapshotted when the document was created. */
export type DocumentPartyResponse = {
  name: string;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  countryCode: string;
  email: string | null;
  phone: string | null;
  taxIdentifier: string | null;
};

/** A persisted line; `total = subtotal - discount + taxAmount`. */
export type InvoiceLineResponse = {
  sequence: number;
  description: string;
  quantity: Money;
  unitAmount: Money;
  discount: Money;
  subtotal: Money;
  taxPolicyType: string;
  taxCode: string;
  taxRate: Money;
  taxAmount: Money;
  total: Money;
};

/** Line tax grouped by tax snapshot. */
export type TaxBreakdownResponse = {
  taxPolicyType: string;
  taxCode: string;
  taxRate: Money;
  taxableAmount: Money;
  taxAmount: Money;
};

export type InvoiceAutomaticCollectionResponse = {
  /** The renewal's own status name. */
  renewalStatus: string;
  nextAttemptAtUtc: string | null;
  collectionDeadlineUtc: string | null;
};

/**
 * Payment eligibility decided by the server; independent of display status
 * and of verified settlement.
 */
export type InvoicePaymentResponse = {
  isPayable: boolean;
  availability: InvoicePaymentAvailability | string;
  automaticCollection: InvoiceAutomaticCollectionResponse | null;
};

/** A verified payment (administrative view). */
export type AdminFinancialDocumentPaymentResponse = {
  paymentTransactionId: string;
  providerName: string | null;
  methodType: string | null;
  merchantReference: string;
  providerReference: string | null;
  completedAtUtc: string | null;
};

/** An issued document's real id and public number. */
export type FinancialDocumentReferenceResponse = {
  id: string;
  number: string;
};

export type FinancialDocumentSubscriptionResponse = {
  subscriptionId: string;
  subscriptionPurchaseId: string | null;
  subscriptionRenewalId: string | null;
  planCode: string | null;
  /** The plan's current display name: a reference, not part of the document. */
  planName: string | null;
  billingInterval: string | null;
  periodStartUtc: string | null;
  periodEndUtc: string | null;
};

/** Lines and totals of the invoice a receipt's payment settled. */
export type InvoiceBreakdownResponse = {
  subtotal: Money;
  totalDiscount: Money;
  taxAmount: Money;
  total: Money;
  lines: InvoiceLineResponse[];
  taxBreakdown: TaxBreakdownResponse[];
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
  listInvoices: { method: "GET", path: "/api/v1/admin/invoices" },
  invoiceDetail: { method: "GET", path: "/api/v1/admin/invoices/{invoiceId}" },
  listReceipts: { method: "GET", path: "/api/v1/admin/receipts" },
  receiptDetail: { method: "GET", path: "/api/v1/admin/receipts/{receiptId}" },
} as const;

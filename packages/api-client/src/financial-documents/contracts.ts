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

export type {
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
};

export const customerInvoiceDisplayStatuses = [
  "Issued",
  "Overdue",
  "Paid",
  "Void",
] as const satisfies ReadonlyArray<Exclude<InvoiceDisplayStatus, "Draft">>;

export const subscriptionReceiptSources = [
  "SubscriptionPurchase",
  "SubscriptionRenewal",
] as const satisfies ReadonlyArray<ReceiptSource>;

export function isCustomerInvoiceDisplayStatus(
  value: string,
): value is (typeof customerInvoiceDisplayStatuses)[number] {
  return customerInvoiceDisplayStatuses.some((status) => status === value);
}

export function isSubscriptionReceiptSource(
  value: string,
): value is (typeof subscriptionReceiptSources)[number] {
  return subscriptionReceiptSources.some((source) => source === value);
}

export const financialDocumentListDefaultLimit = 20;
export const financialDocumentListMaxLimit = 100;

type Money = number | string;

export type CustomerInvoicesListQuery = {
  billingAccountOwnerType: BillingAccountOwnerType;
  status?: Exclude<InvoiceDisplayStatus, "Draft">;
  issuedFromUtc?: string;
  issuedToUtc?: string;
  cursor?: string;
  limit?: number;
};

export type CustomerReceiptsListQuery = {
  billingAccountOwnerType: BillingAccountOwnerType;
  source: (typeof subscriptionReceiptSources)[number];
  issuedFromUtc?: string;
  issuedToUtc?: string;
  cursor?: string;
  limit?: number;
};

export type CustomerFinancialDocumentPaymentResponse = {
  providerName: string | null;
  methodType: string | null;
  merchantReference: string;
  completedAtUtc: string | null;
};

export type CustomerInvoiceSummaryResponse = {
  id: string;
  number: string;
  description: string | null;
  status: InvoiceStatus | string;
  displayStatus: InvoiceDisplayStatus | string;
  isOverdue: boolean;
  sourceType: InvoiceSourceType | string;
  billingAccountOwnerType: BillingAccountOwnerType | string;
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

export type CustomerInvoicesListResponse = {
  items: CustomerInvoiceSummaryResponse[];
  nextCursor: string | null;
};

export type CustomerInvoiceDetailResponse = CustomerInvoiceSummaryResponse & {
  issuer: DocumentPartyResponse | null;
  recipient: DocumentPartyResponse | null;
  lines: InvoiceLineResponse[];
  taxBreakdown: TaxBreakdownResponse[];
  settlement: CustomerFinancialDocumentPaymentResponse | null;
};

export type CustomerReceiptSummaryResponse = {
  id: string;
  number: string;
  description: string;
  source: ReceiptSource | string;
  billingAccountOwnerType: BillingAccountOwnerType | string;
  currencyCode: string;
  amountReceived: Money;
  issuedAtUtc: string;
  paidAtUtc: string;
  payment: CustomerFinancialDocumentPaymentResponse;
  invoice: FinancialDocumentReferenceResponse | null;
  subscription: FinancialDocumentSubscriptionResponse | null;
  walletTransactionId: string | null;
};

export type CustomerReceiptsListResponse = {
  items: CustomerReceiptSummaryResponse[];
  nextCursor: string | null;
};

export type CustomerReceiptDetailResponse = CustomerReceiptSummaryResponse & {
  issuer: DocumentPartyResponse;
  recipient: DocumentPartyResponse;
  invoiceBreakdown: InvoiceBreakdownResponse | null;
};

export type CustomerInvoiceDetailPath = { invoiceId: string };
export type CustomerReceiptDetailPath = { receiptId: string };

export const financialDocumentsOperations = {
  requestReceiptPdf: {
    method: "POST",
    path: "/api/v1/receipts/{receiptId}/export",
  },
  requestInvoicePdf: {
    method: "POST",
    path: "/api/v1/invoices/{invoiceId}/export",
  },
  listInvoices: { method: "GET", path: "/api/v1/invoices" },
  invoiceDetail: { method: "GET", path: "/api/v1/invoices/{invoiceId}" },
  listReceipts: { method: "GET", path: "/api/v1/receipts" },
  receiptDetail: { method: "GET", path: "/api/v1/receipts/{receiptId}" },
} as const;

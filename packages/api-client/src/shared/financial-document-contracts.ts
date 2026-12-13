/** Shared wire contracts used by the independently authorized customer and admin APIs. */
export const invoiceStatuses = [
  "Draft",
  "Issued",
  "Paid",
  "Overdue",
  "Void",
] as const;
export type InvoiceStatus = (typeof invoiceStatuses)[number];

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

export type FinancialDocumentMoney = number | string;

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

export type InvoiceLineResponse = {
  sequence: number;
  description: string;
  quantity: FinancialDocumentMoney;
  unitAmount: FinancialDocumentMoney;
  discount: FinancialDocumentMoney;
  subtotal: FinancialDocumentMoney;
  taxPolicyType: string;
  taxCode: string;
  taxRate: FinancialDocumentMoney;
  taxAmount: FinancialDocumentMoney;
  total: FinancialDocumentMoney;
};

export type TaxBreakdownResponse = {
  taxPolicyType: string;
  taxCode: string;
  taxRate: FinancialDocumentMoney;
  taxableAmount: FinancialDocumentMoney;
  taxAmount: FinancialDocumentMoney;
};

export type InvoiceAutomaticCollectionResponse = {
  renewalStatus: string;
  nextAttemptAtUtc: string | null;
  collectionDeadlineUtc: string | null;
};

export type InvoicePaymentResponse = {
  isPayable: boolean;
  availability: InvoicePaymentAvailability | string;
  automaticCollection: InvoiceAutomaticCollectionResponse | null;
};

export type FinancialDocumentReferenceResponse = {
  id: string;
  number: string;
};

export type FinancialDocumentSubscriptionResponse = {
  subscriptionId: string;
  subscriptionPurchaseId: string | null;
  subscriptionRenewalId: string | null;
  planCode: string | null;
  planName: string | null;
  billingInterval: string | null;
  periodStartUtc: string | null;
  periodEndUtc: string | null;
};

export type InvoiceBreakdownResponse = {
  subtotal: FinancialDocumentMoney;
  totalDiscount: FinancialDocumentMoney;
  taxAmount: FinancialDocumentMoney;
  total: FinancialDocumentMoney;
  lines: InvoiceLineResponse[];
  taxBreakdown: TaxBreakdownResponse[];
};

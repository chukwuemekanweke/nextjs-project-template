import type {
  AdminFinancialDocumentPaymentResponse,
  AdminInvoiceDetailResponse,
  AdminInvoiceSummaryResponse,
  AdminReceiptDetailResponse,
  DocumentPartyResponse,
} from "@template/api-client/admin-financial-documents";

/*
 * PREVIEW ONLY. Wire-level fixtures for the admin financial-document reads,
 * used only by tests (mappers and live compositions). Synthetic parties,
 * numbers and references; distinct invoice and receipt ids. Production
 * modules must never import this file.
 */

export const FIXTURE_INVOICE_ID = "01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f";
export const FIXTURE_RECEIPT_ID = "01938a52-7a2b-7d3c-8e5f-6a7b8c9d0e1f";
export const FIXTURE_PAYMENT_ID = "0193a000-0000-7000-8000-000000000021";
export const FIXTURE_SOURCE_PAYMENT_ID = "0193a000-0000-7000-8000-000000000022";
export const FIXTURE_SUBSCRIPTION_ID = "0193a000-0000-7000-8000-000000000031";
export const FIXTURE_ACCOUNT_ID = "0193a000-0000-7000-8000-000000000011";
export const FIXTURE_TENANT_ID = "1203d9d1-2a6b-48ef-9cc1-e561a23aff72";

export function fixtureParty(
  name: string,
  overrides: Partial<DocumentPartyResponse> = {},
): DocumentPartyResponse {
  return {
    addressLine1: "1 Fixture Street",
    addressLine2: null,
    city: "Fixture City",
    countryCode: "NG",
    email: "billing@fixture.invalid",
    name,
    phone: null,
    postalCode: "100001",
    region: "Lagos",
    taxIdentifier: null,
    ...overrides,
  };
}

export const fixtureSettlement: AdminFinancialDocumentPaymentResponse = {
  completedAtUtc: "2026-11-12T10:01:00Z",
  merchantReference: "FIXPAY-0002",
  methodType: "card",
  paymentTransactionId: FIXTURE_PAYMENT_ID,
  providerName: "Fixture Provider",
  providerReference: "prov-ref-0002",
};

const subscription = {
  billingInterval: "Monthly",
  periodEndUtc: "2026-12-12T00:00:00Z",
  periodStartUtc: "2026-11-12T00:00:00Z",
  planCode: "standard",
  planName: "Fixture Standard",
  subscriptionId: FIXTURE_SUBSCRIPTION_ID,
  subscriptionPurchaseId: "0193a000-0000-7000-8000-000000000041",
  subscriptionRenewalId: null,
};

/** A paid NGN 12,500.50 invoice (VAT 7.5% on NGN 11,628.37). */
export function fixtureInvoiceResponse(
  overrides: Partial<AdminInvoiceDetailResponse> = {},
): AdminInvoiceDetailResponse {
  return {
    amountDue: "0.000000000",
    amountPaid: "12500.500000000",
    billingAccountDisplayName: "Fixture Customer Ltd",
    billingAccountId: FIXTURE_ACCOUNT_ID,
    billingAccountOwnerType: "Tenant",
    createdAtUtc: "2026-11-12T09:57:00Z",
    currencyCode: "NGN",
    description: "Fixture Standard subscription",
    displayStatus: "Paid",
    documentVersion: 3,
    dueAtUtc: "2026-11-19T00:00:00Z",
    id: FIXTURE_INVOICE_ID,
    isOverdue: false,
    issuedAtUtc: "2026-11-12T09:58:00Z",
    issuer: fixtureParty("Fixture Issuer Ltd", {
      email: "accounts@fixture.invalid",
      taxIdentifier: "FIX-TIN-0001",
    }),
    lastStatusTransitionAtUtc: "2026-11-12T10:01:00Z",
    lines: [
      {
        description: "Fixture Standard plan (monthly)",
        discount: 0,
        quantity: 1,
        sequence: 1,
        subtotal: "11628.37",
        taxAmount: "872.13",
        taxCode: "VAT",
        taxPolicyType: "ExplicitRate",
        taxRate: "7.5000",
        total: "12500.50",
        unitAmount: "11628.37",
      },
    ],
    number: "FIX-INV-0142",
    paidAtUtc: "2026-11-12T10:01:00Z",
    payment: {
      automaticCollection: null,
      availability: "Paid",
      isPayable: false,
    },
    receipt: { id: FIXTURE_RECEIPT_ID, number: "FIX-RCT-0142" },
    recipient: fixtureParty("Fixture Customer Ltd", {
      addressLine2: "Suite 4",
      email: "customer@fixture.invalid",
      phone: "+234 800 000 0000",
    }),
    settlement: fixtureSettlement,
    sourcePaymentTransactionId: FIXTURE_PAYMENT_ID,
    sourceType: "SubscriptionPurchase",
    status: "Paid",
    subscription,
    subtotal: "11628.37",
    taxAmount: "872.13",
    taxBreakdown: [
      {
        taxAmount: "872.13",
        taxCode: "VAT",
        taxPolicyType: "ExplicitRate",
        taxRate: "7.5000",
        taxableAmount: "11628.37",
      },
    ],
    tenantId: FIXTURE_TENANT_ID,
    total: "12500.500000000",
    totalDiscount: 0,
    voidReason: null,
    voidedAtUtc: null,
    voidedBy: null,
    ...overrides,
  };
}

/** A draft: no number, dates, snapshots, receipt or settlement. */
export function fixtureDraftInvoiceResponse(): AdminInvoiceDetailResponse {
  return fixtureInvoiceResponse({
    amountDue: "12500.50",
    amountPaid: 0,
    displayStatus: "Draft",
    documentVersion: 1,
    dueAtUtc: null,
    issuedAtUtc: null,
    issuer: null,
    lastStatusTransitionAtUtc: null,
    number: null,
    paidAtUtc: null,
    payment: {
      automaticCollection: null,
      availability: "NotIssued",
      isPayable: false,
    },
    receipt: null,
    recipient: null,
    settlement: null,
    sourcePaymentTransactionId: null,
    status: "Draft",
  });
}

export function fixtureInvoiceSummaryResponse(
  overrides: Partial<AdminInvoiceSummaryResponse> = {},
): AdminInvoiceSummaryResponse {
  const detail = fixtureInvoiceResponse();
  return {
    amountDue: detail.amountDue,
    amountPaid: detail.amountPaid,
    billingAccountId: detail.billingAccountId,
    billingAccountOwnerType: detail.billingAccountOwnerType,
    currencyCode: detail.currencyCode,
    customerEmail: "customer@fixture.invalid",
    customerName: "Fixture Customer Ltd",
    description: detail.description,
    displayStatus: detail.displayStatus,
    dueAtUtc: detail.dueAtUtc,
    id: detail.id,
    isOverdue: detail.isOverdue,
    issuedAtUtc: detail.issuedAtUtc,
    number: detail.number,
    paidAtUtc: detail.paidAtUtc,
    payment: detail.payment,
    receipt: detail.receipt,
    sourceType: detail.sourceType,
    status: detail.status,
    subscription: detail.subscription,
    subtotal: detail.subtotal,
    taxAmount: detail.taxAmount,
    tenantId: detail.tenantId,
    total: detail.total,
    totalDiscount: detail.totalDiscount,
    voidedAtUtc: null,
    ...overrides,
  };
}

/**
 * The receipt for `fixtureInvoiceResponse`, read by its own id. Its number
 * and parties are its own; `amountReceived` differs from the invoice total
 * in tests that prove nothing is borrowed from the invoice.
 */
export function fixtureReceiptResponse(
  overrides: Partial<AdminReceiptDetailResponse> = {},
): AdminReceiptDetailResponse {
  return {
    amountReceived: "12500.50",
    billingAccountDisplayName: "Fixture Customer Ltd",
    billingAccountId: FIXTURE_ACCOUNT_ID,
    billingAccountOwnerType: "Tenant",
    currencyCode: "NGN",
    description: "Payment for Fixture Standard subscription",
    documentVersion: 1,
    id: FIXTURE_RECEIPT_ID,
    invoice: { id: FIXTURE_INVOICE_ID, number: "FIX-INV-0142" },
    invoiceBreakdown: {
      lines: fixtureInvoiceResponse().lines,
      subtotal: "11628.37",
      taxAmount: "872.13",
      taxBreakdown: fixtureInvoiceResponse().taxBreakdown,
      total: "12500.50",
      totalDiscount: 0,
    },
    issuedAtUtc: "2026-11-12T10:02:00Z",
    issuer: fixtureParty("Fixture Receipt Issuer Ltd"),
    number: "FIX-RCT-0142",
    paidAtUtc: "2026-11-12T10:01:00Z",
    payment: fixtureSettlement,
    recipient: fixtureParty("Fixture Receipt Payer", {
      email: "payer@fixture.invalid",
    }),
    source: "SubscriptionPurchase",
    subscription,
    tenantId: FIXTURE_TENANT_ID,
    walletTransactionId: null,
    ...overrides,
  };
}

/** A wallet top-up receipt: no invoice, breakdown or subscription. */
export function fixtureWalletReceiptResponse(): AdminReceiptDetailResponse {
  return fixtureReceiptResponse({
    amountReceived: "5000.25",
    description: "Wallet top-up",
    invoice: null,
    invoiceBreakdown: null,
    number: "FIX-RCT-0200",
    source: "WalletTopUp",
    subscription: null,
    walletTransactionId: "0193a000-0000-7000-8000-000000000051",
  });
}

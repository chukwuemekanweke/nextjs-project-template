import type {
  CustomerInvoiceDetailResponse,
  CustomerReceiptDetailResponse,
} from "@template/api-client/financial-documents";
import { describe, expect, it } from "vitest";
import {
  mapCustomerInvoice,
  mapCustomerReceipt,
} from "./billing-documents-mappers";
import {
  invoiceDocumentContent,
  receiptDocumentContent,
} from "./billing-documents-model";

const party = {
  addressLine1: "1 Main Street",
  addressLine2: null,
  city: "Lagos",
  countryCode: "NG",
  email: "customer@example.test",
  name: "Customer",
  phone: "+2348000000000",
  postalCode: null,
  region: null,
  taxIdentifier: "TAX-1",
};

const line = {
  description: "Pro plan",
  discount: "5.125",
  quantity: "1.5",
  sequence: 1,
  subtotal: "150.375",
  taxAmount: "10.125",
  taxCode: "VAT-A",
  taxPolicyType: "Exclusive",
  taxRate: "7.5",
  total: "155.375",
  unitAmount: "100.25",
};

const subscription = {
  billingInterval: "Monthly",
  periodEndUtc: "2027-01-01T00:00:00Z",
  periodStartUtc: "2026-12-01T00:00:00Z",
  planCode: "PRO",
  planName: "Pro",
  subscriptionId: "01938a52-0000-7000-8000-000000000001",
  subscriptionPurchaseId: null,
  subscriptionRenewalId: "01938a52-0000-7000-8000-000000000002",
};

const invoice = (
  overrides: Partial<CustomerInvoiceDetailResponse> = {},
): CustomerInvoiceDetailResponse => ({
  amountDue: "155.375",
  amountPaid: "0",
  billingAccountOwnerType: "Stakeholder",
  currencyCode: "KWD",
  description: "Pro renewal",
  displayStatus: "Issued",
  dueAtUtc: "2026-12-08T09:00:00Z",
  id: "01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f",
  isOverdue: false,
  issuedAtUtc: "2026-12-01T09:00:00Z",
  issuer: party,
  lines: [line],
  number: "INV-1",
  paidAtUtc: null,
  payment: {
    automaticCollection: {
      collectionDeadlineUtc: "2026-12-10T09:00:00Z",
      nextAttemptAtUtc: "2026-12-07T09:00:00Z",
      renewalStatus: "RetryScheduled",
    },
    availability: "AutomaticCollection",
    isPayable: false,
  },
  receipt: null,
  recipient: { ...party, name: "Historical Customer" },
  settlement: null,
  sourceType: "SubscriptionRenewal",
  status: "Issued",
  subscription,
  subtotal: "150.375",
  taxAmount: "10.125",
  taxBreakdown: [
    {
      taxAmount: "10.125",
      taxableAmount: "135.000",
      taxCode: "VAT-A",
      taxPolicyType: "Exclusive",
      taxRate: "7.5",
    },
    {
      taxAmount: "0",
      taxableAmount: "15.375",
      taxCode: "EXEMPT",
      taxPolicyType: "Exempt",
      taxRate: "0",
    },
  ],
  total: "155.375",
  totalDiscount: "5.125",
  voidedAtUtc: null,
  ...overrides,
});

const receipt = (source: string): CustomerReceiptDetailResponse => ({
  amountReceived: "155.375",
  billingAccountOwnerType: "Stakeholder",
  currencyCode: "NGN",
  description: "Subscription",
  id: "01938a52-7a2b-7d3c-8e5f-6a7b8c9d0e1f",
  invoice: { id: invoice().id, number: "INV-1" },
  invoiceBreakdown: {
    lines: [line],
    subtotal: "150.375",
    taxAmount: "10.125",
    taxBreakdown: invoice().taxBreakdown,
    total: "155.375",
    totalDiscount: "5.125",
  },
  issuedAtUtc: "2026-12-01T00:00:01Z",
  issuer: party,
  number: "RCT-1",
  paidAtUtc: "2026-12-01T00:00:00Z",
  payment: {
    completedAtUtc: "2026-12-01T00:00:00Z",
    merchantReference: "pay-1",
    methodType: "Card",
    providerName: "Provider",
  },
  recipient: party,
  source,
  subscription,
  walletTransactionId: null,
});

describe("customer invoice mapping", () => {
  it.each(["Issued", "Overdue", "Paid", "Void", "FutureStatus"])(
    "preserves authoritative display status %s",
    (displayStatus) => {
      const mapped = mapCustomerInvoice(invoice({ displayStatus }), 3)!;
      expect(mapped.status).toBe(displayStatus);
      expect(invoiceDocumentContent(mapped).status?.label).toBe(displayStatus);
    },
  );

  it("preserves immutable parties, detailed lines, tax groups and collection metadata", () => {
    const mapped = mapCustomerInvoice(invoice(), 3)!;
    expect(mapped.billedTo).toMatchObject({
      name: "Historical Customer",
      phone: "+2348000000000",
      taxIdentifier: "TAX-1",
    });
    expect(mapped.lineItems[0]).toMatchObject({
      amount: "155.375",
      discount: "5.125",
      quantity: "1.5",
      subtotal: "150.375",
      taxAmount: "10.125",
    });
    expect(mapped.taxBreakdown).toHaveLength(2);
    expect(mapped.collection).toMatchObject({
      collectionDeadlineUtc: "2026-12-10T09:00:00Z",
      renewalStatus: "RetryScheduled",
    });
    expect(mapped.subscription?.planCode).toBe("PRO");
  });

  it("never replaces a missing payment timestamp with the issue date", () => {
    const mapped = mapCustomerInvoice(
      invoice({
        amountDue: 0,
        amountPaid: "155.375",
        displayStatus: "Paid",
        paidAtUtc: null,
        settlement: {
          completedAtUtc: null,
          merchantReference: "pay-1",
          methodType: "Card",
          providerName: "Provider",
        },
      }),
      3,
    )!;
    expect(mapped.payment?.paidAtUtc).toBeNull();
    expect(mapped.issuedAtUtc).toBe("2026-12-01T09:00:00Z");
  });

  it("preserves void timestamps and missing related receipts", () => {
    const mapped = mapCustomerInvoice(
      invoice({ displayStatus: "Void", voidedAtUtc: "2026-12-02T09:00:00Z" }),
      3,
    )!;
    expect(mapped.voidedAtUtc).toBe("2026-12-02T09:00:00Z");
    expect(mapped.payment).toBeNull();
  });

  it("never presents a draft through customer routes", () => {
    expect(
      mapCustomerInvoice(
        invoice({ displayStatus: "Draft", status: "Draft" }),
        3,
      ),
    ).toBeNull();
  });
});

describe("customer receipt mapping", () => {
  it("keeps a subscription receipt valid while its invoice is pending", () => {
    const mapped = mapCustomerReceipt(receipt("SubscriptionPurchase"), 3)!;
    expect(mapped).toMatchObject({
      issuedAtUtc: "2026-12-01T00:00:01Z",
      subscription: { planName: "Pro" },
      totalPaid: "155.375",
    });
    expect(mapped.taxBreakdown).toHaveLength(2);
    expect(receiptDocumentContent(mapped).facts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: "Issue date" }),
        expect.objectContaining({ label: "Related invoice" }),
      ]),
    );
  });

  it.each(["WalletTopUp", "FutureSource"])(
    "refuses unsupported source %s",
    (source) => {
      expect(mapCustomerReceipt(receipt(source), 3)).toBeNull();
    },
  );

  it("uses neutral wording when invoice references and breakdowns are absent", () => {
    const mapped = mapCustomerReceipt(
      {
        ...receipt("SubscriptionRenewal"),
        invoice: null,
        invoiceBreakdown: null,
      },
      3,
    )!;
    expect(mapped.invoice).toBeNull();
    expect(mapped.lineItems).toEqual([]);
    expect(mapped.notes).toEqual([
      "Invoice breakdown is not available for this receipt.",
    ]);
    expect(receiptDocumentContent(mapped).facts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Description",
          value: "Subscription",
        }),
      ]),
    );
  });
});

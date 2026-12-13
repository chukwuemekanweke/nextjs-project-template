import type { CustomerReceiptDetailResponse } from "@template/api-client/financial-documents";
import { describe, expect, it } from "vitest";
import { mapCustomerReceipt } from "./billing-documents-mappers";

const party = {
  addressLine1: "1 Main Street",
  addressLine2: null,
  city: "Lagos",
  countryCode: "NG",
  email: "customer@example.test",
  name: "Customer",
  phone: null,
  postalCode: null,
  region: null,
  taxIdentifier: null,
};

const receipt = (source: string): CustomerReceiptDetailResponse => ({
  amountReceived: "1500.50",
  billingAccountOwnerType: "Stakeholder",
  currencyCode: "NGN",
  description: "Subscription",
  id: "01938a52-7a2b-7d3c-8e5f-6a7b8c9d0e1f",
  invoice: null,
  invoiceBreakdown: null,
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
  subscription: null,
  walletTransactionId: null,
});

describe("customer receipt mapping", () => {
  it("keeps a subscription receipt valid while its invoice is pending", () => {
    expect(
      mapCustomerReceipt(receipt("SubscriptionPurchase"), 2),
    ).toMatchObject({ invoice: null, lineItems: [], totalPaid: "1500.50" });
  });

  it("refuses to present a wallet receipt through the customer subscription route", () => {
    expect(mapCustomerReceipt(receipt("WalletTopUp"), 2)).toBeNull();
  });
});

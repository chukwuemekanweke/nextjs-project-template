import { invoice, receipt } from "./billing-api.preview.fixtures";
import { describe, expect, it } from "vitest";
import {
  mapCustomerInvoice,
  mapCustomerReceipt,
} from "./billing-documents-mappers";
import {
  invoiceDocumentContent,
  receiptDocumentContent,
} from "./billing-documents-model";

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

import { describe, expect, it } from "vitest";
import {
  mapAdminInvoiceDetail,
  mapAdminInvoiceRow,
  mapAdminReceiptDetail,
  mapDocumentParty,
} from "./admin-invoices-mappers";
import {
  FIXTURE_INVOICE_ID,
  FIXTURE_PAYMENT_ID,
  FIXTURE_RECEIPT_ID,
  FIXTURE_SOURCE_PAYMENT_ID,
  FIXTURE_SUBSCRIPTION_ID,
  fixtureDraftInvoiceResponse,
  fixtureInvoiceResponse,
  fixtureInvoiceSummaryResponse,
  fixtureParty,
  fixtureReceiptResponse,
  fixtureWalletReceiptResponse,
} from "./invoices-api.preview.fixtures";
import {
  DRAFT_DOCUMENT_WATERMARK,
  describeCollection,
  describeInvoiceStatus,
  invoiceDocumentContent as invoiceContent,
  invoiceMilestones,
  invoiceTitle,
} from "./invoices-model";
import { receiptDocumentContent as receiptContent } from "./receipts-model";

/** `formatMoney` separates code and amount with a no-break space. */
const plain = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value).replace(/\u00a0/g, " ")) as T;
const invoiceDocumentContent = (...args: Parameters<typeof invoiceContent>) =>
  plain(invoiceContent(...args));
const receiptDocumentContent = (...args: Parameters<typeof receiptContent>) =>
  plain(receiptContent(...args));
const text = (value: unknown) => JSON.stringify(value);

describe("invoice summary mapping", () => {
  it("keeps stored and display status apart and badges the display status", () => {
    const row = mapAdminInvoiceRow(
      fixtureInvoiceSummaryResponse({
        displayStatus: "Overdue",
        isOverdue: true,
        receipt: null,
        status: "Issued",
      }),
    );
    expect(row).toMatchObject({
      displayStatus: "Overdue",
      isOverdue: true,
      receiptId: null,
      receiptNumber: null,
      status: "Issued",
    });
    expect(describeInvoiceStatus(row.displayStatus)).toEqual({
      label: "Overdue",
      tone: "danger",
    });
  });

  it("maps a draft without inventing a number, issue date or plan", () => {
    const row = mapAdminInvoiceRow(
      fixtureInvoiceSummaryResponse({
        displayStatus: "Draft",
        issuedAtUtc: null,
        number: null,
        status: "Draft",
        subscription: null,
      }),
    );
    expect(row.invoiceNumber).toBeNull();
    expect(row.issuedAtUtc).toBeNull();
    expect(row.planLabel).toBeNull();
    expect(row.subscriptionId).toBeNull();
    expect(row.id).toBe(FIXTURE_INVOICE_ID);
    expect(invoiceTitle(row)).toBe("Draft invoice");
    expect(text(row)).not.toContain(FIXTURE_INVOICE_ID.slice(0, 8) + "-INV");
  });

  it("uses the receipt and subscription references as given, never account ids as users", () => {
    const row = mapAdminInvoiceRow(fixtureInvoiceSummaryResponse());
    expect(row).toMatchObject({
      customerId: null,
      planLabel: "Fixture Standard · monthly",
      receiptId: FIXTURE_RECEIPT_ID,
      receiptNumber: "FIX-RCT-0142",
      subscriptionId: FIXTURE_SUBSCRIPTION_ID,
    });
  });
});

describe("invoice status presentation", () => {
  it.each([
    ["Draft", "Draft", "info"],
    ["Issued", "Issued", "warning"],
    ["Overdue", "Overdue", "danger"],
    ["Paid", "Paid", "success"],
    ["Void", "Void", "neutral"],
  ])("shows %s as %s", (status, label, tone) => {
    expect(describeInvoiceStatus(status)).toEqual({ label, tone });
  });

  it("never relabels a lifecycle status as a payment obligation", () => {
    for (const status of ["Draft", "Issued", "Overdue", "Paid", "Void"]) {
      expect(describeInvoiceStatus(status).label).not.toBe("Due");
    }
    // No legacy aliases: "Due" and "Open" are not backend statuses.
    expect(describeInvoiceStatus("Due")).toEqual({
      label: "Due",
      tone: "neutral",
    });
    expect(describeInvoiceStatus("Open")).toEqual({
      label: "Open",
      tone: "neutral",
    });
  });

  it("shows the backend display status, not the persisted one", () => {
    const row = mapAdminInvoiceRow(
      fixtureInvoiceSummaryResponse({
        displayStatus: "Overdue",
        status: "Issued",
      }),
    );
    expect(row.status).toBe("Issued");
    expect(describeInvoiceStatus(row.displayStatus).label).toBe("Overdue");
  });

  it("keeps a persisted Overdue status and still presents displayStatus", () => {
    const row = mapAdminInvoiceRow(
      fixtureInvoiceSummaryResponse({
        displayStatus: "Overdue",
        status: "Overdue",
      }),
    );
    expect(row.status).toBe("Overdue");
    expect(describeInvoiceStatus(row.displayStatus)).toEqual({
      label: "Overdue",
      tone: "danger",
    });
  });

  it.each([
    ["constructor", "Constructor"],
    ["__proto__", "Proto"],
    ["PartiallyRefunded", "Partially refunded"],
  ])("shows unknown status %s neutrally in words", (status, label) => {
    expect(describeInvoiceStatus(status)).toEqual({ label, tone: "neutral" });
  });
});

describe("invoice detail mapping", () => {
  const paid = mapAdminInvoiceDetail(fixtureInvoiceResponse(), 2);

  it("formats NGN 12,500.50 without rescaling", () => {
    const content = invoiceDocumentContent(paid);
    const markup = text(content);
    expect(markup).toContain("NGN 12,500.50");
    expect(markup).not.toContain("NGN 125.01");
    expect(markup).not.toContain("1,250,050");
    expect(content.totals).toContainEqual({
      emphasis: "total",
      label: "Total",
      value: "NGN 12,500.50",
    });
  });

  it("uses persisted totals, tax breakdown, amount paid and amount due", () => {
    const content = invoiceDocumentContent(
      mapAdminInvoiceDetail(
        fixtureInvoiceResponse({
          amountDue: "1000.00",
          amountPaid: "500.00",
          // Deliberately not lines - discount + tax: nothing is recomputed.
          total: "1500.00",
          totalDiscount: "25.00",
        }),
        2,
      ),
    );
    expect(content.totals).toEqual([
      { label: "Subtotal", value: "NGN 11,628.37" },
      { label: "Discount", value: "−NGN 25.00" },
      { id: "tax-0", label: "VAT (7.5%)", value: "NGN 872.13" },
      { emphasis: "total", label: "Total", value: "NGN 1,500.00" },
      { label: "Amount paid", value: "NGN 500.00" },
      { emphasis: "balance", label: "Amount due", value: "NGN 1,000.00" },
    ]);
    expect(content.lineItems).toEqual([
      {
        amount: "NGN 11,628.37",
        description: "Fixture Standard plan (monthly)",
        detail: "VAT (7.5%): NGN 872.13 · Line total NGN 12,500.50",
        id: "line-1",
        quantity: "1",
        unitPrice: "NGN 11,628.37",
      },
    ]);
  });

  it("renders the historical party snapshots exactly", () => {
    const content = invoiceDocumentContent(paid);
    expect(content.issuerName).toBe("Fixture Issuer Ltd");
    expect(content.parties).toEqual([
      {
        label: "Billed to",
        lines: [
          "1 Fixture Street",
          "Suite 4",
          "Fixture City, Lagos 100001",
          "NG",
          "customer@fixture.invalid",
          "+234 800 000 0000",
        ],
        name: "Fixture Customer Ltd",
      },
      {
        label: "From",
        lines: [
          "1 Fixture Street",
          "Fixture City, Lagos 100001",
          "NG",
          "accounts@fixture.invalid",
          "Tax ID FIX-TIN-0001",
        ],
        name: "Fixture Issuer Ltd",
      },
    ]);
    expect(
      mapDocumentParty(
        fixtureParty("Bare", {
          addressLine1: null,
          city: null,
          email: null,
          postalCode: null,
          region: null,
        }),
      ).addressLines,
    ).toEqual(["NG"]);
  });

  it("keeps settlement separate from the originating payment and collection", () => {
    const detail = mapAdminInvoiceDetail(
      fixtureInvoiceResponse({
        sourcePaymentTransactionId: FIXTURE_SOURCE_PAYMENT_ID,
      }),
    );
    expect(detail.settlement?.paymentTransactionId).toBe(FIXTURE_PAYMENT_ID);
    expect(detail.sourcePaymentTransactionId).toBe(FIXTURE_SOURCE_PAYMENT_ID);
    expect(detail.collection).toEqual({
      automaticCollection: null,
      availability: "Paid",
      isPayable: false,
    });
    expect(detail.receipt).toEqual({
      id: FIXTURE_RECEIPT_ID,
      number: "FIX-RCT-0142",
    });
    expect(invoiceDocumentContent(detail).notice).toEqual({
      content:
        "Paid on 12 Nov 2026 · Fixture Provider · Card · Ref FIXPAY-0002 · Receipt FIX-RCT-0142",
      tone: "success",
    });
  });

  it("maps a draft with no number, dates, snapshots or receipt", () => {
    const draft = mapAdminInvoiceDetail(fixtureDraftInvoiceResponse());
    expect(draft).toMatchObject({
      invoiceNumber: null,
      issuedAtUtc: null,
      issuer: null,
      receipt: null,
      recipient: null,
      settlement: null,
    });
    const content = invoiceDocumentContent(draft);
    expect(content.title).toBe("Draft invoice");
    expect(content.number).toBe("Not assigned (draft)");
    expect(content.parties).toEqual([]);
    expect(content.issuerName).toBeUndefined();
    expect(content.status).toEqual({ label: "Draft", tone: "info" });
    expect(text(content.facts)).not.toContain("Issue date");
    expect(DRAFT_DOCUMENT_WATERMARK).toMatch(/DRAFT/);
  });

  it("describes void and missing subscription and receipt", () => {
    const voided = mapAdminInvoiceDetail(
      fixtureInvoiceResponse({
        displayStatus: "Void",
        receipt: null,
        status: "Void",
        subscription: null,
        voidReason: "Issued in error",
        voidedAtUtc: "2026-11-13T08:00:00Z",
        voidedBy: "Fixture Administrator",
      }),
    );
    expect(voided.subscription).toBeNull();
    expect(voided.planLabel).toBeNull();
    expect(voided.receipt).toBeNull();
    expect(invoiceDocumentContent(voided).notice).toEqual({
      content: "Voided on 13 Nov 2026. Reason: Issued in error",
      tone: "neutral",
    });
  });

  it("lists only recorded milestones, newest first, without invented actors", () => {
    expect(invoiceMilestones(paid)).toEqual([
      { atUtc: "2026-11-12T10:01:00Z", id: "paid", label: "Paid" },
      { atUtc: "2026-11-12T09:58:00Z", id: "issued", label: "Issued" },
      { atUtc: "2026-11-12T09:57:00Z", id: "created", label: "Created" },
    ]);
    expect(
      invoiceMilestones(mapAdminInvoiceDetail(fixtureDraftInvoiceResponse())),
    ).toEqual([
      { atUtc: "2026-11-12T09:57:00Z", id: "created", label: "Created" },
    ]);
  });

  it.each([
    "AutomaticCollection",
    "PaymentInProgress",
    "PaymentMethodRequired",
    "SettlementPending",
    "CollectionEnded",
  ])("never claims %s collected or settled the invoice", (availability) => {
    const { label } = describeCollection({
      automaticCollection: null,
      availability,
      isPayable: false,
    });
    expect(label).not.toMatch(/\bcollected\b|\bsettled\b|verified/i);
  });

  it("describes collection only from supplied dates, unknown values neutrally", () => {
    expect(
      describeCollection({
        automaticCollection: {
          collectionDeadlineUtc: null,
          nextAttemptAtUtc: "2026-11-20T08:00:00Z",
          renewalStatus: "AwaitingCollection",
        },
        availability: "AutomaticCollection",
        isPayable: false,
      }),
    ).toEqual({
      details: [
        "Renewal awaiting collection",
        "Next attempt 20 Nov 2026 · 08:00 UTC",
      ],
      label: "Automatic collection via saved payment method",
      tone: "info",
    });
    expect(
      describeCollection({
        automaticCollection: null,
        availability: "FutureState",
        isPayable: false,
      }),
    ).toEqual({
      details: [],
      label: "Collection status: Future state",
      tone: "neutral",
    });
  });

  it("uses the currency directory precision when known, own digits otherwise", () => {
    const amount = fixtureInvoiceResponse({ total: "12500.5" });
    expect(
      invoiceDocumentContent(mapAdminInvoiceDetail(amount, null)).totals,
    ).toContainEqual({
      emphasis: "total",
      label: "Total",
      value: "NGN 12,500.5",
    });
    expect(
      invoiceDocumentContent(mapAdminInvoiceDetail(amount, 2)).totals,
    ).toContainEqual({
      emphasis: "total",
      label: "Total",
      value: "NGN 12,500.50",
    });
  });
});

describe("receipt mapping", () => {
  it("maps the receipt independently of any invoice", () => {
    const receipt = mapAdminReceiptDetail(
      fixtureReceiptResponse({ amountReceived: "9000.25" }),
      2,
    );
    expect(receipt).toMatchObject({
      amountReceived: "9000.25",
      id: FIXTURE_RECEIPT_ID,
      invoice: { id: FIXTURE_INVOICE_ID, number: "FIX-INV-0142" },
      receiptNumber: "FIX-RCT-0142",
    });
    const content = receiptDocumentContent(receipt);
    expect(content.number).toBe("FIX-RCT-0142");
    expect(content.highlight).toEqual({
      detail: "Paid on 12 Nov 2026 · 10:01 UTC",
      label: "Amount received",
      value: "NGN 9,000.25",
    });
    // The receipt amount is its own, never the invoice total.
    expect(content.totals?.at(-1)).toEqual({
      emphasis: "balance",
      label: "Amount received",
      value: "NGN 9,000.25",
    });
    expect(content.parties?.map((party) => party.name)).toEqual([
      "Fixture Receipt Payer",
      "Fixture Receipt Issuer Ltd",
    ]);
    expect(content.status).toEqual({ label: "Paid", tone: "success" });
    expect(receipt).not.toHaveProperty("status");
  });

  it("renders the persisted invoice breakdown when present", () => {
    const content = receiptDocumentContent(
      mapAdminReceiptDetail(fixtureReceiptResponse(), 2),
    );
    expect(content.lineItems.map((line) => line.id)).toEqual(["line-1"]);
    expect(content.totals).toContainEqual({
      emphasis: "total",
      label: "Invoice total",
      value: "NGN 12,500.50",
    });
    expect(text(content.facts)).toContain("FIX-INV-0142");
    expect(text(content.facts)).toContain("prov-ref-0002");
  });

  it("maps a wallet top-up receipt without an invoice, breakdown or subscription", () => {
    const receipt = mapAdminReceiptDetail(fixtureWalletReceiptResponse(), 2);
    expect(receipt).toMatchObject({
      invoice: null,
      invoiceBreakdown: null,
      source: "WalletTopUp",
      subscription: null,
      walletTransactionId: "0193a000-0000-7000-8000-000000000051",
    });
    const content = receiptDocumentContent(receipt);
    expect(content.lineItems).toEqual([
      { amount: "NGN 5,000.25", description: "Wallet top-up", id: "receipt" },
    ]);
    expect(content.totals).toEqual([
      { emphasis: "total", label: "Amount received", value: "NGN 5,000.25" },
    ]);
    expect(text(content.facts)).not.toContain("Invoice");
    expect(text(content.facts)).toContain("Wallet top-up");
  });

  it("keeps a nullable wallet reference and subscription", () => {
    const receipt = mapAdminReceiptDetail(fixtureReceiptResponse());
    expect(receipt.walletTransactionId).toBeNull();
    expect(receipt.subscription?.subscriptionId).toBe(FIXTURE_SUBSCRIPTION_ID);
    expect(receipt.payment).toEqual({
      completedAtUtc: "2026-11-12T10:01:00Z",
      merchantReference: "FIXPAY-0002",
      methodType: "card",
      paymentTransactionId: FIXTURE_PAYMENT_ID,
      providerName: "Fixture Provider",
      providerReference: "prov-ref-0002",
    });
  });
});

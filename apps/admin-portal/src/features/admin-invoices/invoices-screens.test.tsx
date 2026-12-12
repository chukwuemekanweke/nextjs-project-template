import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { adminNavigation } from "@/config/navigation";
import { InvoiceDetailScreen } from "./invoice-detail";
import { InvoiceReceiptScreen } from "./invoice-receipt";
import { describeInvoiceStatus } from "./invoices-model";
import { InvoicesScreen } from "./invoices-list";
import {
  SAMPLE_DOCUMENT_WATERMARK,
  fixtureInvoiceSummary,
  invoiceDetailPreviews,
  invoiceListPreviews,
  receiptPreviews,
  unavailableInvoiceSummary,
} from "./invoices-preview.fixtures";
import { DEFAULT_INVOICE_FILTERS } from "./invoices-url";

/*
 * Static rendering of ADM-INVOICES, ADM-INVOICE-DETAIL and the receipt
 * sheet from isolated fixtures. Layout, print and responsive behaviour are
 * covered by `invoices-screens.browser.test.tsx`; live data by
 * `admin-invoices-live.test.tsx`.
 */

const render = (node: ReactNode) =>
  renderToStaticMarkup(node).replace(/ /g, " ");

describe("describeInvoiceStatus", () => {
  it("maps known statuses", () => {
    expect(describeInvoiceStatus("Paid")).toEqual({
      label: "Paid",
      tone: "success",
    });
    expect(describeInvoiceStatus("Issued")).toEqual({
      label: "Issued",
      tone: "warning",
    });
    expect(describeInvoiceStatus("Overdue").tone).toBe("danger");
    expect(describeInvoiceStatus("Draft").label).toBe("Draft");
  });

  it.each([
    ["constructor", "Constructor"],
    ["toString", "To string"],
    ["__proto__", "Proto"],
    ["ProviderReview", "Provider review"],
  ])(
    "shows unknown status %s in words, never as an inherited property",
    (status, label) => {
      expect(describeInvoiceStatus(status)).toEqual({
        label,
        tone: "neutral",
      });
    },
  );
});

describe("InvoicesScreen", () => {
  const list = (name: keyof typeof invoiceListPreviews, props: object = {}) =>
    render(
      <InvoicesScreen
        state={invoiceListPreviews[name]!}
        summary={fixtureInvoiceSummary}
        {...props}
      />,
    );

  it("renders KPIs, filters and the eight reference columns", () => {
    const markup = list("ready");
    expect(markup).toMatch(/<h1[^>]*>Invoices &amp; receipts<\/h1>/);
    for (const kpi of [
      "Invoiced (30d)",
      "Collected (30d)",
      "Outstanding",
      "Overdue",
    ]) {
      expect(markup).toContain(`data-kpi="${kpi}"`);
    }
    for (const header of [
      "Invoice",
      "Customer",
      "Plan",
      "Amount",
      "Status",
      "Issued",
      "Due",
      "Receipt",
    ]) {
      expect(markup).toContain(`>${header}</th>`);
    }
    expect(markup).toContain("NGN 15,000.00");
    for (const status of [
      "Paid",
      "Issued",
      "Overdue",
      "Void",
      "Draft",
      "Provider review",
    ]) {
      expect(markup).toContain(`>${status}</span>`);
    }
    expect(markup).toContain("No receipt");
    expect(markup).toContain("Showing 1–7 of 7");
  });

  it("renders a draft by its status, without a number or issue date", () => {
    const markup = list("ready");
    expect(markup).toContain("Draft · no number");
    expect(markup).toContain("Not issued");
    expect(markup).toContain("NGN 12,500.50");
  });

  it("disables export and filters with their reason", () => {
    const markup = list("ready");
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>.*Export CSV/);
    expect(markup).toContain("Export is not available yet.");
    expect(markup).toContain("Filtering is not available yet.");
  });

  it("offers the backend filters when filtering is live", () => {
    const markup = list("ready", {
      filters: DEFAULT_INVOICE_FILTERS,
      onFiltersChange: () => undefined,
    });
    for (const label of [
      "Search invoice numbers",
      "Search customers",
      "Status",
      "Issue date",
      "Currency",
      "Source",
      "Sort",
    ]) {
      expect(markup, label).toContain(label);
    }
    expect(markup).toContain("All except drafts");
    expect(markup).toContain('<option value="Issued">Issued</option>');
    expect(markup).not.toContain(">Due</option>");
    expect(markup).toContain("Any time");
    expect(markup).not.toContain("Filtering is not available yet.");
  });

  it("disables the issue-date filter for drafts", () => {
    const markup = list("ready", {
      filters: { ...DEFAULT_INVOICE_FILTERS, range: "30d", status: "Draft" },
      onFiltersChange: () => undefined,
    });
    expect(markup).toContain(
      "Drafts have no issue date, so the issue-date filter does not apply.",
    );
    expect(markup).toContain("Drafts are listed only with the Draft status");
    // The inert control never shows the kept 30-day choice as applied.
    expect(markup).toContain("Not applicable to drafts");
    expect(markup).not.toContain("Issue date 30");
  });

  it("describes the page as invoices with their associated receipts", () => {
    const markup = list("ready");
    expect(markup).toContain(
      "View invoices and their associated payment receipts.",
    );
    expect(markup).not.toContain("Every invoice issued");
  });

  it("shows an applied custom range with its dates and an Apply action", () => {
    const markup = list("ready", {
      filters: {
        ...DEFAULT_INVOICE_FILTERS,
        from: "2026-10-01",
        range: "custom",
        to: "2026-10-31",
      },
      onFiltersChange: () => undefined,
    });
    expect(markup).toContain('aria-label="Custom issue-date range"');
    expect(markup).toContain('value="2026-10-01"');
    expect(markup).toContain('value="2026-10-31"');
    expect(markup).toMatch(/<button[^>]*type="submit"[^>]*>Apply<\/button>/);
    expect(markup).not.toContain('aria-invalid="true"');
  });

  it("replaces the pager with Load More for cursor lists", () => {
    const more = list("ready", {
      hasNextPage: true,
      onLoadMore: () => undefined,
    });
    expect(more).toContain("Load more invoices");
    expect(more).not.toContain("Showing 1–7");
    expect(list("ready", { onLoadMore: () => undefined })).toMatch(
      /disabled=""[^>]*>.*All invoices loaded/,
    );
    const failed = list("ready", {
      hasNextPage: true,
      loadMoreError: "The next invoice page could not be loaded.",
      onLoadMore: () => undefined,
    });
    expect(failed).toContain('role="alert"');
    expect(failed).toContain("Retry loading more");
    expect(
      list("ready", {
        hasNextPage: true,
        loadingMore: true,
        onLoadMore: () => undefined,
      }),
    ).toMatch(
      /<button[^>]*disabled=""[^>]*aria-busy="true"|aria-busy="true"[^>]*disabled=""/,
    );
  });

  it("shows unavailable KPIs as text, never as zero", () => {
    const markup = render(
      <InvoicesScreen
        state={invoiceListPreviews.ready!}
        summary={unavailableInvoiceSummary}
      />,
    );
    expect(markup.match(/data-state="unavailable"/g)).toHaveLength(4);
  });

  it("links rows only through a detail URL built from the invoice id", () => {
    expect(list("ready")).not.toContain("<a ");
    const linked = list("ready", {
      detailHref: (row: { id: string }) => `/invoices/${row.id}`,
    });
    expect(linked).toContain('href="/invoices/inv-fixture-1"');
    expect(linked).toContain('href="/invoices/inv-fixture-7"');
  });

  it("distinguishes loading, error, empty, unavailable and forbidden", () => {
    expect(list("loading")).toContain("Loading invoices");
    expect(list("error")).toContain("Couldn&#x27;t load this list");
    expect(list("empty")).toContain("No invoices yet");
    expect(list("unavailable")).toContain(
      "The backend has no invoice API yet.",
    );
    expect(list("forbidden")).toContain("financial-documents.read");
    expect(list("forbidden")).not.toContain("<table");
  });
});

describe("InvoiceDetailScreen", () => {
  const detail = (
    name: keyof typeof invoiceDetailPreviews,
    props: object = {},
  ) =>
    render(
      <InvoiceDetailScreen
        brandName="Template"
        state={invoiceDetailPreviews[name]!}
        {...props}
      />,
    );

  it("renders the document, related records and milestones", () => {
    const markup = detail("paid", { backHref: "/invoices" });
    expect(markup).toMatch(/<h1[^>]*>FIX-INV-0142<\/h1>/);
    expect(markup).toMatch(/<article[^>]*data-print-paper=""/);
    for (const text of [
      "Fixture Customer Ltd · Fixture Standard · monthly",
      "Billed to",
      "Fixture Issuer Ltd",
      "Tax ID FIX-TIN-0001",
      "Amount due",
      "VAT (7.5%)",
      "NGN 12,500.50",
      "Paid on 12 Nov 2026 · Fixture Provider · Card · Ref FIXPAY-0002 · Receipt FIX-RCT-0142",
      "Document milestones",
      "Settled by verified payment",
    ]) {
      expect(markup, text).toContain(text);
    }
    expect(markup).toContain('href="/invoices"');
    expect(markup).not.toContain("data-document-watermark");
  });

  it("renders issued, overdue and void notices without payment claims", () => {
    const due = detail("issued");
    // Header badge and printed sheet both use the backend status name.
    expect(due.match(/>Issued<\/span>/g)?.length).toBeGreaterThanOrEqual(2);
    expect(due).not.toContain(">Due</span>");
    expect(due).toContain("Payment due by 19 Nov 2026.");
    expect(due).toContain("Automatic collection via saved payment method");
    expect(due).toContain("Next attempt 20 Nov 2026 · 08:00 UTC");
    expect(due).toContain("No verified payment");
    expect(detail("overdue")).toContain("Payment overdue since 19 Nov 2026.");
    const voided = detail("void");
    expect(voided).toContain("Voided on 13 Nov 2026. Reason: Issued in error");
    expect(voided).toContain("Fixture Administrator");
  });

  it("marks a draft on screen and on paper, without a number or parties", () => {
    const markup = detail("draft");
    expect(markup).toMatch(/<h1[^>]*>Draft invoice<\/h1>/);
    expect(markup).toContain("DRAFT — NOT AN ISSUED INVOICE");
    expect(markup).toContain("data-document-watermark");
    expect(markup).toContain("Not assigned (draft)");
    expect(markup).toContain("data-missing-snapshots");
    expect(markup).not.toContain("Billed to");
    expect(markup).toMatch(/disabled=""[^>]*>Issue invoice/);
    expect(markup).toContain(
      "Manual issuance, resending and PDF download are not available yet.",
    );
  });

  it("keeps the sample watermark for isolated previews", () => {
    const markup = detail("paid", { watermark: SAMPLE_DOCUMENT_WATERMARK });
    expect(markup).toContain(SAMPLE_DOCUMENT_WATERMARK);
  });

  it("links related records only through ids and URL builders", () => {
    expect(detail("paid")).not.toContain("<a ");
    const linked = detail("paid", {
      customerHref: (id: string) => `/users/${id}`,
      paymentHref: (id: string) => `/payments/${id}`,
      receiptHref: (id: string) => `/invoices/${id}/receipt`,
      subscriptionHref: (id: string) => `/subscriptions/${id}`,
    });
    expect(linked).toContain(
      'href="/payments/0193a000-0000-7000-8000-000000000021"',
    );
    expect(linked).toContain(
      'href="/subscriptions/0193a000-0000-7000-8000-000000000031"',
    );
    expect(linked).toContain(
      'href="/invoices/01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f/receipt"',
    );
    // No user id is returned, so the customer is never linked.
    expect(linked).not.toContain('href="/users/');
    expect(
      detail("issued", {
        receiptHref: (id: string) => `/invoices/${id}/receipt`,
      }),
    ).not.toContain("/receipt");
  });

  it("disables resend and download with their reason, keeps print", () => {
    const markup = detail("paid");
    expect(markup).toMatch(/disabled=""[^>]*>.*Resend to customer/);
    expect(markup).toMatch(/disabled=""[^>]*>.*Download PDF/);
    expect(markup).toContain(
      "Resending and PDF download are not available yet.",
    );
    expect(markup).not.toMatch(/<button[^>]*disabled=""[^>]*>.*?Print</);
  });

  it("renders non-ready states without a document", () => {
    for (const [name, text] of [
      ["loading", "Loading invoice"],
      ["notFound", "Invoice not found"],
      ["error", "Couldn&#x27;t load invoice"],
      ["unavailable", "The backend has no invoice API yet."],
      ["forbidden", "financial-documents.read"],
    ] as const) {
      const markup = detail(name);
      expect(markup, text).toContain(text);
      expect(markup).not.toContain("<article");
    }
  });
});

describe("InvoiceReceiptScreen", () => {
  const receipt = (name: keyof typeof receiptPreviews, props: object = {}) =>
    render(
      <InvoiceReceiptScreen
        brandName="Template"
        state={receiptPreviews[name]!}
        {...props}
      />,
    );

  it("renders the receipt's own number, amount and parties", () => {
    const markup = receipt("invoiceLinked", {
      invoiceHref: "/invoices/x",
      invoiceLabel: "FIX-INV-0142",
    });
    expect(markup).toMatch(/<h1[^>]*>FIX-RCT-0142<\/h1>/);
    expect(markup).toContain("Amount received");
    expect(markup).toContain("Fixture Receipt Payer");
    expect(markup).toContain("Fixture Receipt Issuer Ltd");
    expect(markup).toContain("Invoice total");
    expect(markup).toContain('href="/invoices/x"');
    expect(markup).not.toContain("data-document-watermark");
  });

  it("renders a wallet top-up receipt without invoice line items", () => {
    const markup = receipt("walletTopUp");
    expect(markup).toContain("FIX-RCT-0200");
    expect(markup).toContain("Wallet top-up");
    expect(markup).toContain("NGN 5,000.25");
    expect(markup).toContain("No invoice reference");
    expect(markup).toContain("0193a000-0000-7000-8000-000000000051");
    expect(markup).not.toContain("Invoice total");
  });

  it("offers a refresh while no receipt has been issued", () => {
    const markup = receipt("notIssued", { onRetry: () => undefined });
    expect(markup).toContain(
      "No receipt has been issued for this invoice yet.",
    );
    expect(markup).toContain("Check again");
    expect(markup).not.toContain("<article");
  });

  it("names the failed record in non-ready states", () => {
    expect(receipt("notFound")).toContain("Receipt not found");
    expect(receipt("notFound", { fallbackLabel: "Invoice" })).toContain(
      "Invoice not found",
    );
    expect(receipt("forbidden")).toContain("financial-documents.read");
    expect(receipt("loading")).toContain("Loading receipt");
  });
});

it("publishes Invoices in navigation, under Operations, gated by financial-documents.read", () => {
  const operations = adminNavigation.find(
    (group) => group.label === "Operations",
  );
  expect(operations?.items).toContainEqual({
    href: "/invoices",
    label: "Invoices",
    permission: "financial-documents.read",
  });
});

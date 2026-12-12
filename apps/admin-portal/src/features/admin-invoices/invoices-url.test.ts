import { describe, expect, it } from "vitest";
import {
  DEFAULT_INVOICE_FILTERS,
  invoiceDetailHref,
  invoiceFiltersToSearchParams,
  invoiceListQuery,
  invoiceReceiptHref,
  parseInvoiceFilters,
  resolveInvoiceIssuedRange,
  safeInvoicesReturnTo,
} from "./invoices-url";

const now = new Date("2026-11-30T23:30:00-05:00");

describe("invoice list URL state", () => {
  it("round-trips every supported filter", () => {
    const params = new URLSearchParams(
      "status=Overdue&issued=custom&from=2026-10-01&to=2026-10-31&number=INV&customer=Ada&currency=ngn&source=SubscriptionRenewal&sort=Total:Ascending",
    );
    const filters = parseInvoiceFilters(params);
    expect(filters).toEqual({
      currency: "NGN",
      customer: "Ada",
      from: "2026-10-01",
      number: "INV",
      range: "custom",
      sort: "Total:Ascending",
      source: "SubscriptionRenewal",
      status: "Overdue",
      to: "2026-10-31",
    });
    expect(parseInvoiceFilters(invoiceFiltersToSearchParams(filters))).toEqual(
      filters,
    );
  });

  it("drops unknown, legacy and malformed values instead of guessing", () => {
    expect(
      parseInvoiceFilters(
        new URLSearchParams(
          "status=Due&issued=custom&from=2026-10-31&to=2026-10-01&currency=naira&source=PaymentTransaction&sort=Amount:Descending&page=3&cursor=x",
        ),
      ),
    ).toEqual(DEFAULT_INVOICE_FILTERS);
  });

  it("stores no cursor or page and omits defaults", () => {
    expect(
      invoiceFiltersToSearchParams(DEFAULT_INVOICE_FILTERS).toString(),
    ).toBe("");
    const params = invoiceFiltersToSearchParams({
      ...DEFAULT_INVOICE_FILTERS,
      from: "2026-10-01",
      range: "7d",
      status: "Paid",
      to: "2026-10-02",
    });
    expect(params.toString()).toBe("issued=7d&status=Paid");
  });
});

describe("invoice list query", () => {
  it("defaults to every issued invoice, newest first, with no date limit", () => {
    expect(invoiceListQuery(DEFAULT_INVOICE_FILTERS, now)).toEqual({
      currencyCode: undefined,
      customer: undefined,
      issuedFromUtc: undefined,
      issuedToUtc: undefined,
      limit: 20,
      number: undefined,
      sortBy: "IssuedAt",
      sortDirection: "Descending",
      sourceType: undefined,
      status: undefined,
    });
  });

  it("sends Issued for the Due choice and a half-open UTC issue range", () => {
    expect(
      invoiceListQuery(
        {
          ...DEFAULT_INVOICE_FILTERS,
          currency: "USD",
          customer: " Ada ",
          from: "2024-02-29",
          number: " INV-1 ",
          range: "custom",
          sort: "DueAt:Ascending",
          source: "ExternalBusinessOperation",
          status: "Issued",
          to: "2024-03-01",
        },
        now,
      ),
    ).toEqual({
      currencyCode: "USD",
      customer: "Ada",
      issuedFromUtc: "2024-02-29T00:00:00Z",
      issuedToUtc: "2024-03-02T00:00:00.000Z",
      limit: 20,
      number: "INV-1",
      sortBy: "DueAt",
      sortDirection: "Ascending",
      sourceType: "ExternalBusinessOperation",
      status: "Issued",
    });
  });

  it("resolves presets in UTC days and keeps them stable during the day", () => {
    const filters = { ...DEFAULT_INVOICE_FILTERS, range: "30d" as const };
    expect(resolveInvoiceIssuedRange(filters, now)).toEqual({
      end: "2026-12-01",
      start: "2026-11-02",
    });
    expect(invoiceListQuery(filters, now)).toEqual(
      invoiceListQuery(filters, new Date("2026-12-01T00:00:01Z")),
    );
  });

  it("never limits drafts by an issue date", () => {
    const draft = {
      ...DEFAULT_INVOICE_FILTERS,
      range: "7d" as const,
      status: "Draft" as const,
    };
    const query = invoiceListQuery(draft, now);
    expect(query.status).toBe("Draft");
    expect(query.issuedFromUtc).toBeUndefined();
    expect(query.issuedToUtc).toBeUndefined();
  });
});

describe("invoice return navigation", () => {
  it("accepts only a same-origin invoices list destination", () => {
    expect(
      safeInvoicesReturnTo("/invoices?status=Paid&sort=Total:Ascending"),
    ).toBe("/invoices?status=Paid&sort=Total:Ascending");
    for (const value of [
      null,
      "",
      "https://evil.example/invoices",
      "//evil.example/invoices",
      "/invoices/abc",
      "/payments",
      "javascript:alert(1)",
      "http://[::1",
    ]) {
      expect(safeInvoicesReturnTo(value), String(value)).toBe("/invoices");
    }
  });

  it("carries the filtered list through detail and receipt links", () => {
    const list = "/invoices?status=Paid";
    expect(invoiceDetailHref("a b", list)).toBe(
      "/invoices/a%20b?returnTo=%2Finvoices%3Fstatus%3DPaid",
    );
    expect(invoiceReceiptHref("id", list)).toBe(
      "/invoices/id/receipt?returnTo=%2Finvoices%3Fstatus%3DPaid",
    );
    expect(invoiceDetailHref("id", "/invoices")).toBe("/invoices/id");
  });
});

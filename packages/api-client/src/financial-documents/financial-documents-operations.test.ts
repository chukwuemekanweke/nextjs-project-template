import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import { financialDocumentsOperations } from "./contracts";

const server = setupServer();
const api = () => createApiClient({ baseUrl: "http://api.test" });
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("customer financial document operations", () => {
  it("uses only the six customer endpoints", () => {
    expect(financialDocumentsOperations).toEqual({
      requestInvoicePdf: {
        method: "POST",
        path: "/api/v1/invoices/{invoiceId}/export",
      },
      requestReceiptPdf: {
        method: "POST",
        path: "/api/v1/receipts/{receiptId}/export",
      },
      invoiceDetail: { method: "GET", path: "/api/v1/invoices/{invoiceId}" },
      listInvoices: { method: "GET", path: "/api/v1/invoices" },
      listReceipts: { method: "GET", path: "/api/v1/receipts" },
      receiptDetail: { method: "GET", path: "/api/v1/receipts/{receiptId}" },
    });
    expect(JSON.stringify(financialDocumentsOperations)).not.toContain("admin");
  });

  it("serializes invoice owner, filters, limit and opaque cursor", async () => {
    let search = "";
    server.use(
      http.get("http://api.test/api/v1/invoices", ({ request }) => {
        search = new URL(request.url).searchParams.toString();
        return HttpResponse.json({ items: [], nextCursor: "next" });
      }),
    );
    await api().financialDocuments.listInvoices({
      billingAccountOwnerType: "Stakeholder",
      cursor: "opaque+/= token",
      issuedFromUtc: "2026-12-01T00:00:00Z",
      issuedToUtc: "2027-01-01T00:00:00Z",
      limit: 20,
      status: "Overdue",
    });
    const params = new URLSearchParams(search);
    expect(Object.fromEntries(params)).toEqual({
      BillingAccountOwnerType: "Stakeholder",
      Cursor: "opaque+/= token",
      IssuedFromUtc: "2026-12-01T00:00:00Z",
      IssuedToUtc: "2027-01-01T00:00:00Z",
      Limit: "20",
      Status: "Overdue",
    });
  });

  it("keeps receipt source server-side and reads details by document ids", async () => {
    const paths: string[] = [];
    server.use(
      http.get("http://api.test/api/v1/receipts", ({ request }) => {
        paths.push(new URL(request.url).pathname + new URL(request.url).search);
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
      http.get("http://api.test/api/v1/invoices/:id", ({ request }) => {
        paths.push(new URL(request.url).pathname);
        return HttpResponse.json({ id: "invoice" });
      }),
      http.get("http://api.test/api/v1/receipts/:id", ({ request }) => {
        paths.push(new URL(request.url).pathname);
        return HttpResponse.json({ id: "receipt" });
      }),
    );
    await api().financialDocuments.listReceipts({
      billingAccountOwnerType: "Stakeholder",
      source: "SubscriptionRenewal",
    });
    await api().financialDocuments.invoiceDetail({ invoiceId: "invoice-id" });
    await api().financialDocuments.receiptDetail({ receiptId: "receipt-id" });
    expect(paths).toEqual([
      "/api/v1/receipts?BillingAccountOwnerType=Stakeholder&Source=SubscriptionRenewal",
      "/api/v1/invoices/invoice-id",
      "/api/v1/receipts/receipt-id",
    ]);
  });
});

import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  expectTypeOf,
  it,
} from "vitest";
import { createApiClient } from "../api-client";
import {
  adminFinancialDocumentsOperations,
  invoiceDisplayStatuses,
  invoiceStatuses,
  type AdminInvoicesListQuery,
  type InvoiceDisplayStatus,
  type InvoiceStatus,
} from "./contracts";
import {
  getAdminInvoiceDetail,
  getAdminReceiptDetail,
  listAdminInvoices,
  listAdminReceipts,
} from "./operations";

const server = setupServer();
const client = () => createApiClient({ baseUrl: "http://api.test" });
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const invoiceId = "01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f";
const receiptId = "01938a52-7a2b-7d3c-8e5f-6a7b8c9d0e1f";
const tenantId = "1203d9d1-2a6b-48ef-9cc1-e561a23aff72";
const accountId = "0193a000-0000-7000-8000-000000000011";
const stakeholderId = "0193a000-0000-7000-8000-000000000012";

describe("admin invoice statuses", () => {
  it("mirrors the backend persisted statuses, including Overdue", () => {
    expect(invoiceStatuses).toEqual([
      "Draft",
      "Issued",
      "Paid",
      "Overdue",
      "Void",
    ]);
    expectTypeOf<"Overdue">().toExtend<InvoiceStatus>();
  });

  it("mirrors the backend display statuses as a separate list", () => {
    expect(invoiceDisplayStatuses).toEqual([
      "Draft",
      "Issued",
      "Overdue",
      "Paid",
      "Void",
    ]);
    expect([...invoiceDisplayStatuses].sort()).toEqual(
      [...invoiceStatuses].sort(),
    );
    expectTypeOf<"Overdue">().toExtend<InvoiceDisplayStatus>();
    expectTypeOf<
      (typeof invoiceDisplayStatuses)[number]
    >().toEqualTypeOf<InvoiceDisplayStatus>();
  });

  it("filters lists by display status", () => {
    expectTypeOf<
      NonNullable<AdminInvoicesListQuery["status"]>
    >().toEqualTypeOf<InvoiceDisplayStatus>();
  });
});

describe("admin financial document operations", () => {
  it("declares four reads and two PDF requests on the admin document paths", () => {
    expect(adminFinancialDocumentsOperations).toEqual({
      requestInvoicePdf: {
        method: "POST",
        path: "/api/v1/admin/invoices/{invoiceId}/export",
      },
      requestReceiptPdf: {
        method: "POST",
        path: "/api/v1/admin/receipts/{receiptId}/export",
      },
      invoiceDetail: {
        method: "GET",
        path: "/api/v1/admin/invoices/{invoiceId}",
      },
      listInvoices: { method: "GET", path: "/api/v1/admin/invoices" },
      listReceipts: { method: "GET", path: "/api/v1/admin/receipts" },
      receiptDetail: {
        method: "GET",
        path: "/api/v1/admin/receipts/{receiptId}",
      },
    });
  });

  it("serializes every invoice filter, explicit false and an opaque cursor", async () => {
    let search = "";
    server.use(
      http.get("http://api.test/api/v1/admin/invoices", ({ request }) => {
        search = new URL(request.url).searchParams.toString();
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    await listAdminInvoices(client(), {
      billingAccountId: accountId,
      currencyCode: "NGN",
      cursor: "opaque+/=",
      customer: "Ada Lovelace",
      dueFromUtc: "2026-11-01T00:00:00Z",
      dueToUtc: "2026-12-01T00:00:00Z",
      issuedFromUtc: "2026-10-01T00:00:00Z",
      issuedToUtc: "2026-11-01T00:00:00Z",
      limit: 50,
      number: "INV-2026",
      overdue: false,
      paidFromUtc: "2026-10-15T00:00:00Z",
      paidToUtc: "2026-10-16T00:00:00Z",
      sortBy: "Total",
      sortDirection: "Ascending",
      sourceType: "SubscriptionRenewal",
      stakeholderId,
      status: "Issued",
      tenantId,
    });
    expect(search).toBe(
      [
        "Status=Issued",
        "Overdue=false",
        "Number=INV-2026",
        `TenantId=${tenantId}`,
        `BillingAccountId=${accountId}`,
        `StakeholderId=${stakeholderId}`,
        "Customer=Ada+Lovelace",
        "SourceType=SubscriptionRenewal",
        "CurrencyCode=NGN",
        "IssuedFromUtc=2026-10-01T00%3A00%3A00Z",
        "IssuedToUtc=2026-11-01T00%3A00%3A00Z",
        "DueFromUtc=2026-11-01T00%3A00%3A00Z",
        "DueToUtc=2026-12-01T00%3A00%3A00Z",
        "PaidFromUtc=2026-10-15T00%3A00%3A00Z",
        "PaidToUtc=2026-10-16T00%3A00%3A00Z",
        "SortBy=Total",
        "SortDirection=Ascending",
        "Cursor=opaque%2B%2F%3D",
        "Limit=50",
      ].join("&"),
    );
    expect(search).not.toMatch(/Page/);
  });

  it("omits every undefined invoice filter", async () => {
    let search = "unset";
    server.use(
      http.get("http://api.test/api/v1/admin/invoices", ({ request }) => {
        search = new URL(request.url).search;
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    await listAdminInvoices(client());
    expect(search).toBe("");
    await listAdminInvoices(client(), { overdue: true, status: "Draft" });
    expect(search).toBe("?Status=Draft&Overdue=true");
  });

  it("serializes every receipt filter without an invoice status", async () => {
    let search = "";
    server.use(
      http.get("http://api.test/api/v1/admin/receipts", ({ request }) => {
        search = new URL(request.url).searchParams.toString();
        return HttpResponse.json({ items: [], nextCursor: "next" });
      }),
    );
    await expect(
      listAdminReceipts(client(), {
        billingAccountId: accountId,
        currencyCode: "USD",
        cursor: "c2",
        customer: "Example",
        issuedFromUtc: "2026-10-01T00:00:00Z",
        issuedToUtc: "2026-11-01T00:00:00Z",
        limit: 100,
        number: "RCT-",
        paidFromUtc: "2026-10-02T00:00:00Z",
        paidToUtc: "2026-10-03T00:00:00Z",
        sortBy: "Amount",
        sortDirection: "Descending",
        source: "WalletTopUp",
        stakeholderId,
        tenantId,
      }),
    ).resolves.toEqual({ items: [], nextCursor: "next" });
    expect(search).toBe(
      [
        "Number=RCT-",
        `TenantId=${tenantId}`,
        `BillingAccountId=${accountId}`,
        `StakeholderId=${stakeholderId}`,
        "Customer=Example",
        "Source=WalletTopUp",
        "CurrencyCode=USD",
        "IssuedFromUtc=2026-10-01T00%3A00%3A00Z",
        "IssuedToUtc=2026-11-01T00%3A00%3A00Z",
        "PaidFromUtc=2026-10-02T00%3A00%3A00Z",
        "PaidToUtc=2026-10-03T00%3A00%3A00Z",
        "SortBy=Amount",
        "SortDirection=Descending",
        "Cursor=c2",
        "Limit=100",
      ].join("&"),
    );
    expect(search).not.toMatch(/Status|Page/);
  });

  it("reads invoice and receipt details by their own ids without a query", async () => {
    const seen: string[] = [];
    server.use(
      http.get(
        `http://api.test/api/v1/admin/invoices/${invoiceId}`,
        ({ request }) => {
          seen.push(new URL(request.url).search);
          return HttpResponse.json({ id: invoiceId });
        },
      ),
      http.get(
        `http://api.test/api/v1/admin/receipts/${receiptId}`,
        ({ request }) => {
          seen.push(new URL(request.url).search);
          return HttpResponse.json({ id: receiptId });
        },
      ),
    );
    await expect(
      getAdminInvoiceDetail(client(), { invoiceId }),
    ).resolves.toEqual({ id: invoiceId });
    await expect(
      getAdminReceiptDetail(client(), { receiptId }),
    ).resolves.toEqual({ id: receiptId });
    expect(seen).toEqual(["", ""]);
  });

  it("escapes path ids and forwards cancellation through the domain client", async () => {
    let path = "";
    server.use(
      http.get("http://api.test/api/v1/admin/receipts/*", ({ request }) => {
        path = new URL(request.url).pathname;
        return HttpResponse.json({});
      }),
    );
    const api = client();
    await api.adminFinancialDocuments.receiptDetail({ receiptId: "a/b" });
    expect(path).toBe("/api/v1/admin/receipts/a%2Fb");

    const controller = new AbortController();
    controller.abort();
    await expect(
      api.adminFinancialDocuments.listInvoices(
        {},
        { signal: controller.signal },
      ),
    ).rejects.toBeDefined();
  });

  it("is registered on the central API client", () => {
    const api = client();
    expect(Object.keys(api.adminFinancialDocuments).sort()).toEqual([
      "invoiceDetail",
      "listInvoices",
      "listReceipts",
      "receiptDetail",
      "requestInvoicePdf",
      "requestReceiptPdf",
    ]);
  });
});

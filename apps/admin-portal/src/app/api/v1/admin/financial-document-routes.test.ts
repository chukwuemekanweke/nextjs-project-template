import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * HTTP-boundary tests for the admin invoice and receipt BFFs (CAF-FE-029).
 * Only the backend is replaced: the routes run with the real server API
 * client and every outbound request is recorded from the stubbed `fetch`.
 */

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  accessToken: "admin-access-token" as string | undefined,
}));

vi.mock("@/config/server-env", () => ({
  serverEnv: {
    API_BASE_URL: "http://backend.test",
    APP_ENVIRONMENT: "test",
    TENANT_ID: "1203d9d1-2a6b-48ef-9cc1-e561a23aff72",
  },
}));
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) =>
        name === "__Host-admin-session" && state.accessToken
          ? { value: state.accessToken }
          : undefined,
    }),
  headers: () => Promise.resolve(new Headers()),
}));

import { GET as getInvoice } from "./invoices/[invoiceId]/route";
import { GET as listInvoices } from "./invoices/route";
import { GET as getReceipt } from "./receipts/[receiptId]/route";
import { GET as listReceipts } from "./receipts/route";

const origin = "https://admin.test/api/v1/admin";
const tenantHeader = "1203d9d1-2a6b-48ef-9cc1-e561a23aff72";
const otherTenant = "0193a000-0000-7000-8000-0000000000aa";
const accountId = "0193a000-0000-7000-8000-000000000011";
const stakeholderId = "0193a000-0000-7000-8000-000000000012";
const invoiceId = "01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f";
const receiptId = "01938a52-7a2b-7d3c-8e5f-6a7b8c9d0e1f";
const page = { items: [], nextCursor: "opaque-next" };

let sent: Request[] = [];
let respond: () => Response = () => Response.json(page);

const problem = (status: number, extra: Record<string, unknown> = {}) =>
  Response.json(
    {
      correlationId: "backend-c-1",
      status,
      title: "Backend problem",
      ...extra,
    },
    { headers: { "content-type": "application/problem+json" }, status },
  );

const detailParams = <K extends string>(key: K, value: string) => ({
  params: Promise.resolve({ [key]: value } as Record<K, string>),
});

beforeEach(() => {
  sent = [];
  state.accessToken = "admin-access-token";
  respond = () => Response.json(page);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push(new Request(input, init));
      return respond();
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const backendUrl = () => new URL(sent[0]!.url);

describe("GET /api/v1/admin/invoices (BFF)", () => {
  it("forwards every allowlisted filter with the server-held bearer token", async () => {
    const response = await listInvoices(
      new Request(
        `${origin}/invoices?Status=Issued&Overdue=false&Number=%20INV-2026%20&TenantId=${otherTenant}&BillingAccountId=${accountId}&StakeholderId=${stakeholderId}&Customer=Ada&SourceType=SubscriptionRenewal&CurrencyCode=NGN&IssuedFromUtc=2026-10-01T00%3A00%3A00Z&IssuedToUtc=2026-11-01T00%3A00%3A00.000Z&DueFromUtc=2026-11-01T00%3A00%3A00Z&DueToUtc=2026-12-01T00%3A00%3A00Z&PaidFromUtc=2026-10-01T00%3A00%3A00%2B01%3A00&PaidToUtc=2026-10-02T00%3A00%3A00Z&SortBy=Total&SortDirection=Ascending&Cursor=opaque%2F%2B%3D%20token&Limit=50&Page=2&PageSize=10&accessToken=stolen&X-Tenant-Id=${otherTenant}`,
      ),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(page);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(sent).toHaveLength(1);
    const url = backendUrl();
    expect(`${url.origin}${url.pathname}`).toBe(
      "http://backend.test/api/v1/admin/invoices",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      BillingAccountId: accountId,
      CurrencyCode: "NGN",
      Cursor: "opaque/+= token",
      Customer: "Ada",
      DueFromUtc: "2026-11-01T00:00:00Z",
      DueToUtc: "2026-12-01T00:00:00Z",
      IssuedFromUtc: "2026-10-01T00:00:00Z",
      IssuedToUtc: "2026-11-01T00:00:00.000Z",
      Limit: "50",
      Number: "INV-2026",
      Overdue: "false",
      PaidFromUtc: "2026-10-01T00:00:00+01:00",
      PaidToUtc: "2026-10-02T00:00:00Z",
      SortBy: "Total",
      SortDirection: "Ascending",
      SourceType: "SubscriptionRenewal",
      StakeholderId: stakeholderId,
      Status: "Issued",
      TenantId: otherTenant,
    });
    expect(sent[0]!.method).toBe("GET");
    expect(sent[0]!.headers.get("authorization")).toBe(
      "Bearer admin-access-token",
    );
    // The TenantId filter narrows results; it never replaces tenant context.
    expect(sent[0]!.headers.get("x-tenant-id")).toBe(tenantHeader);
  });

  it("forwards explicit true and omits absent filters", async () => {
    await listInvoices(new Request(`${origin}/invoices?Overdue=true`));
    expect(backendUrl().search).toBe("?Overdue=true");
    sent = [];
    await listInvoices(new Request(`${origin}/invoices`));
    expect(backendUrl().search).toBe("");
  });

  it.each([
    "Overdue=yes",
    "Overdue=False",
    "Overdue=1",
    "Limit=abc",
    "Limit=-1",
    "Limit=2.5",
    "Status=Due",
    "Status=Open",
    "SourceType=PaymentTransaction",
    "SortBy=Amount",
    "SortDirection=desc",
    "TenantId=tenant-1",
    "BillingAccountId=123",
    "IssuedFromUtc=2026-11-02",
    "DueToUtc=yesterday",
  ])("rejects %s before calling the backend", async (query) => {
    const response = await listInvoices(
      new Request(`${origin}/invoices?${query}`),
    );
    expect(response.status).toBe(400);
    expect(response.headers.get("content-type")).toContain(
      "application/problem+json",
    );
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    const body = (await response.json()) as { code?: string };
    expect(body.code).toBe("validation_failed");
    expect(sent).toHaveLength(0);
  });

  it("sends no credentials without a session and passes the backend's 401 through", async () => {
    state.accessToken = undefined;
    respond = () => problem(401, { code: "unauthorized" });
    const response = await listInvoices(new Request(`${origin}/invoices`));
    expect(sent[0]!.headers.has("authorization")).toBe(false);
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
  });

  it.each([
    [400, "validation_failed"],
    [403, "forbidden"],
    [500, "internal_error"],
  ])("preserves the backend's %s problem", async (status, code) => {
    respond = () =>
      problem(status, {
        code,
        ...(status === 400
          ? { errors: { Cursor: ["Cursor is invalid."] } }
          : {}),
      });
    const response = await listInvoices(
      new Request(`${origin}/invoices?Cursor=stale`),
    );
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    const body = (await response.json()) as Record<string, unknown>;
    if (status < 500) expect(body.code).toBe(code);
  });

  it("never returns the bearer token to the browser", async () => {
    const response = await listInvoices(new Request(`${origin}/invoices`));
    expect(await response.text()).not.toContain("admin-access-token");
  });
});

describe("GET /api/v1/admin/invoices/{invoiceId} (BFF)", () => {
  it("reads the invoice by the route id", async () => {
    respond = () => Response.json({ id: invoiceId });
    const response = await getInvoice(
      new Request(`${origin}/invoices/${invoiceId}?Cursor=x`),
      detailParams("invoiceId", invoiceId),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: invoiceId });
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(backendUrl().pathname).toBe(`/api/v1/admin/invoices/${invoiceId}`);
    expect(backendUrl().search).toBe("");
  });

  it.each([
    [404, "invoice_not_found"],
    [403, "forbidden"],
    [401, "unauthorized"],
    [503, "service_unavailable"],
  ])("passes the backend's %s through", async (status, code) => {
    respond = () => problem(status, { code });
    const response = await getInvoice(
      new Request(`${origin}/invoices/${invoiceId}`),
      detailParams("invoiceId", invoiceId),
    );
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    if (status < 500) {
      expect(((await response.json()) as { code: string }).code).toBe(code);
    }
  });

  it.each(["inv-real-123", "../receipts", ""])(
    "answers a malformed id %j with 404 without calling the backend",
    async (id) => {
      const response = await getInvoice(
        new Request(`${origin}/invoices/x`),
        detailParams("invoiceId", id),
      );
      expect(response.status).toBe(404);
      expect(sent).toHaveLength(0);
    },
  );
});

describe("GET /api/v1/admin/receipts (BFF)", () => {
  it("forwards every allowlisted receipt filter and drops invoice-only ones", async () => {
    const response = await listReceipts(
      new Request(
        `${origin}/receipts?Number=RCT&TenantId=${otherTenant}&BillingAccountId=${accountId}&StakeholderId=${stakeholderId}&Customer=Ada&Source=WalletTopUp&CurrencyCode=USD&IssuedFromUtc=2026-10-01T00%3A00%3A00Z&IssuedToUtc=2026-11-01T00%3A00%3A00Z&PaidFromUtc=2026-10-02T00%3A00%3A00Z&PaidToUtc=2026-10-03T00%3A00%3A00Z&SortBy=Amount&SortDirection=Descending&Cursor=r%2B1&Limit=100&Status=Paid&Overdue=true&SourceType=SubscriptionPurchase`,
      ),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(backendUrl().pathname).toBe("/api/v1/admin/receipts");
    expect(Object.fromEntries(backendUrl().searchParams)).toEqual({
      BillingAccountId: accountId,
      CurrencyCode: "USD",
      Cursor: "r+1",
      Customer: "Ada",
      IssuedFromUtc: "2026-10-01T00:00:00Z",
      IssuedToUtc: "2026-11-01T00:00:00Z",
      Limit: "100",
      Number: "RCT",
      PaidFromUtc: "2026-10-02T00:00:00Z",
      PaidToUtc: "2026-10-03T00:00:00Z",
      SortBy: "Amount",
      SortDirection: "Descending",
      Source: "WalletTopUp",
      StakeholderId: stakeholderId,
      TenantId: otherTenant,
    });
    expect(sent[0]!.headers.get("x-tenant-id")).toBe(tenantHeader);
  });

  it.each(["Source=Invoice", "SortBy=Total", "Limit=ten", "PaidToUtc=soon"])(
    "rejects %s before calling the backend",
    async (query) => {
      const response = await listReceipts(
        new Request(`${origin}/receipts?${query}`),
      );
      expect(response.status).toBe(400);
      expect(sent).toHaveLength(0);
    },
  );

  it("passes the backend's 403 through", async () => {
    respond = () => problem(403, { code: "forbidden" });
    const response = await listReceipts(new Request(`${origin}/receipts`));
    expect(response.status).toBe(403);
  });
});

describe("GET /api/v1/admin/receipts/{receiptId} (BFF)", () => {
  it("reads the receipt by its own id", async () => {
    respond = () => Response.json({ id: receiptId });
    const response = await getReceipt(
      new Request(`${origin}/receipts/${receiptId}`),
      detailParams("receiptId", receiptId),
    );
    expect(response.status).toBe(200);
    expect(backendUrl().pathname).toBe(`/api/v1/admin/receipts/${receiptId}`);
    expect(sent[0]!.headers.get("authorization")).toBe(
      "Bearer admin-access-token",
    );
  });

  it.each([
    [404, "receipt_not_found"],
    [403, "forbidden"],
    [401, "unauthorized"],
  ])("passes the backend's %s through", async (status, code) => {
    respond = () => problem(status, { code });
    const response = await getReceipt(
      new Request(`${origin}/receipts/${receiptId}`),
      detailParams("receiptId", receiptId),
    );
    expect(response.status).toBe(status);
    expect(((await response.json()) as { code: string }).code).toBe(code);
  });

  it("answers a malformed id with 404 without calling the backend", async () => {
    const response = await getReceipt(
      new Request(`${origin}/receipts/x`),
      detailParams("receiptId", "not-a-receipt"),
    );
    expect(response.status).toBe(404);
    expect(sent).toHaveLength(0);
  });

  it("surfaces an unreachable backend as a server problem", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    const response = await getReceipt(
      new Request(`${origin}/receipts/${receiptId}`),
      detailParams("receiptId", receiptId),
    );
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
  });
});

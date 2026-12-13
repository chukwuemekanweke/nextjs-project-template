import { ApiError } from "@template/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCustomerInvoiceDetail: vi.fn(),
  getCustomerReceiptDetail: vi.fn(),
  listCustomerInvoices: vi.fn(),
  listCustomerReceipts: vi.fn(),
  serverClient: { server: true },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: () => Promise.resolve(mocks.serverClient),
}));
vi.mock("@template/api-client/financial-documents", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@template/api-client/financial-documents")
  >()),
  getCustomerInvoiceDetail: mocks.getCustomerInvoiceDetail,
  getCustomerReceiptDetail: mocks.getCustomerReceiptDetail,
  listCustomerInvoices: mocks.listCustomerInvoices,
  listCustomerReceipts: mocks.listCustomerReceipts,
}));

import { GET as invoiceDetail } from "./invoices/[invoiceId]/route";
import { GET as invoices } from "./invoices/route";
import { GET as receiptDetail } from "./receipts/[receiptId]/route";
import { GET as receipts } from "./receipts/route";

afterEach(() => vi.clearAllMocks());
const base = "http://portal.test/api/billing";
const invoiceId = "01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f";
const receiptId = "01938a52-7a2b-7d3c-8e5f-6a7b8c9d0e1f";

describe("customer financial document BFF routes", () => {
  it("forces stakeholder ownership and forwards supported cursor filters", async () => {
    mocks.listCustomerInvoices.mockResolvedValue({
      items: [],
      nextCursor: null,
    });
    await invoices(
      new Request(
        `${base}/invoices?Status=Paid&Cursor=opaque%2F%2B&Limit=20&BillingAccountOwnerType=Tenant`,
      ),
    );
    expect(mocks.listCustomerInvoices).toHaveBeenCalledWith(
      mocks.serverClient,
      {
        billingAccountOwnerType: "Stakeholder",
        cursor: "opaque/+",
        issuedFromUtc: undefined,
        issuedToUtc: undefined,
        limit: 20,
        status: "Paid",
      },
    );
  });

  it("requires one supported subscription receipt source", async () => {
    const invalid = await receipts(
      new Request(`${base}/receipts?Source=WalletTopUp`),
    );
    expect(invalid.status).toBe(400);
    expect(mocks.listCustomerReceipts).not.toHaveBeenCalled();
    mocks.listCustomerReceipts.mockResolvedValue({
      items: [],
      nextCursor: null,
    });
    const valid = await receipts(
      new Request(`${base}/receipts?Source=SubscriptionRenewal`),
    );
    expect(valid.status).toBe(200);
    expect(valid.headers.get("cache-control")).toBe("no-store, private");
  });

  it.each(["SubscriptionPurchase", "SubscriptionRenewal"])(
    "returns a %s receipt with private caching",
    async (source) => {
      mocks.getCustomerReceiptDetail.mockResolvedValue({
        id: receiptId,
        number: "RCT-1",
        source,
      });
      const response = await receiptDetail(
        new Request(`${base}/receipts/${receiptId}`),
        { params: Promise.resolve({ receiptId }) },
      );
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store, private");
      expect(await response.json()).toMatchObject({ source });
    },
  );

  it.each(["WalletTopUp", "FutureReceiptSource"])(
    "returns not found without exposing a %s receipt payload",
    async (source) => {
      mocks.getCustomerReceiptDetail.mockResolvedValue({
        id: receiptId,
        number: "SECRET-RCT",
        source,
      });
      const response = await receiptDetail(
        new Request(`${base}/receipts/${receiptId}`),
        { params: Promise.resolve({ receiptId }) },
      );
      const body = JSON.stringify(await response.json());
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store, private");
      expect(body).not.toContain("SECRET-RCT");
      expect(body).not.toContain(source);
    },
  );

  it("reads detail documents by their own ids and preserves not-found", async () => {
    mocks.getCustomerInvoiceDetail.mockResolvedValue({ id: invoiceId });
    mocks.getCustomerReceiptDetail.mockRejectedValue(
      new ApiError({
        kind: "not-found",
        safeMessage: "Not found",
        status: 404,
      }),
    );
    await invoiceDetail(new Request(`${base}/invoices/${invoiceId}`), {
      params: Promise.resolve({ invoiceId }),
    });
    const missing = await receiptDetail(
      new Request(`${base}/receipts/${receiptId}`),
      { params: Promise.resolve({ receiptId }) },
    );
    expect(mocks.getCustomerInvoiceDetail).toHaveBeenCalledWith(
      mocks.serverClient,
      { invoiceId },
    );
    expect(mocks.getCustomerReceiptDetail).toHaveBeenCalledWith(
      mocks.serverClient,
      { receiptId },
    );
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).toBe("no-store, private");
  });

  it("returns not found for a malformed id without calling the backend", async () => {
    const response = await invoiceDetail(
      new Request(`${base}/invoices/not-an-id`),
      { params: Promise.resolve({ invoiceId: "not-an-id" }) },
    );
    expect(response.status).toBe(404);
    expect(mocks.getCustomerInvoiceDetail).not.toHaveBeenCalled();

    const receiptResponse = await receiptDetail(
      new Request(`${base}/receipts/not-an-id`),
      { params: Promise.resolve({ receiptId: "not-an-id" }) },
    );
    expect(receiptResponse.status).toBe(404);
    expect(mocks.getCustomerReceiptDetail).not.toHaveBeenCalled();
  });

  it.each([
    "IssuedFromUtc=invalid-date",
    "IssuedFromUtc=2026-02-30T00%3A00%3A00Z",
    "IssuedFromUtc=2026-12-13T00%3A00%3A00Z&IssuedToUtc=2026-12-12T00%3A00%3A00Z",
  ])(
    "rejects invalid date filters without calling the backend: %s",
    async (query) => {
      const response = await invoices(new Request(`${base}/invoices?${query}`));
      expect(response.status).toBe(400);
      expect(mocks.listCustomerInvoices).not.toHaveBeenCalled();
    },
  );
});

import type { AdminFinancialDocumentsClient } from "@template/api-client/admin-financial-documents";
import { QueryClient, hashKey, skipToken } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { adminFinancialDocumentsKeys } from "./admin-financial-documents.keys";
import {
  adminInvoiceDetailQueryOptions,
  adminInvoicesListQueryOptions,
  adminReceiptDetailQueryOptions,
  adminReceiptsListQueryOptions,
  isFinancialDocumentId,
} from "./admin-financial-documents.queries";

const invoiceId = "01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f";
const receiptId = "01938a52-7a2b-7d3c-8e5f-6a7b8c9d0e1f";
const signal = { signal: expect.any(AbortSignal) };

const cache = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe("admin financial document keys", () => {
  it("keeps list identity stable and specific to filters, sort and limit", () => {
    const query = { limit: 20, status: "Paid" as const };
    expect(adminFinancialDocumentsKeys.invoiceList(query)).toEqual([
      "admin-financial-documents",
      "invoices",
      "list",
      query,
    ]);
    // Key order is irrelevant to identity; every query-defining field counts.
    const base = hashKey(
      adminFinancialDocumentsKeys.invoiceList({ status: "Paid", limit: 20 }),
    );
    expect(hashKey(adminFinancialDocumentsKeys.invoiceList(query))).toBe(base);
    for (const variant of [
      { ...query, status: "Void" as const },
      { ...query, sortBy: "Total" as const },
      { ...query, sortDirection: "Ascending" as const },
      { ...query, limit: 50 },
      { ...query, currencyCode: "USD" },
    ]) {
      expect(
        hashKey(adminFinancialDocumentsKeys.invoiceList(variant)),
      ).not.toBe(base);
    }
    expect(adminFinancialDocumentsKeys.invoiceDetail(invoiceId)).toEqual([
      "admin-financial-documents",
      "invoices",
      "detail",
      invoiceId,
    ]);
    expect(adminFinancialDocumentsKeys.receiptDetail(receiptId)).toEqual([
      "admin-financial-documents",
      "receipts",
      "detail",
      receiptId,
    ]);
  });
});

describe("admin invoice list query", () => {
  it("starts without a cursor, continues with nextCursor and stops on null", async () => {
    const listInvoices = vi
      .fn()
      .mockResolvedValueOnce({ items: [{ id: "a" }], nextCursor: "opaque/+=2" })
      .mockResolvedValueOnce({ items: [{ id: "b" }], nextCursor: null });
    const client = { listInvoices } as unknown as AdminFinancialDocumentsClient;
    const query = { limit: 20, overdue: false, sortBy: "DueAt" as const };
    const options = adminInvoicesListQueryOptions(client, query);
    const queries = cache();
    const result = await queries.fetchInfiniteQuery({ ...options, pages: 3 });

    expect(listInvoices).toHaveBeenCalledTimes(2);
    expect(listInvoices).toHaveBeenNthCalledWith(
      1,
      { ...query, cursor: undefined },
      signal,
    );
    expect(listInvoices).toHaveBeenNthCalledWith(
      2,
      { ...query, cursor: "opaque/+=2" },
      signal,
    );
    expect(result.pages).toHaveLength(2);
    expect(
      options.getNextPageParam(result.pages[1]!, result.pages, "x", ["x"]),
    ).toBeUndefined();
    expect(options.queryKey).toEqual(
      adminFinancialDocumentsKeys.invoiceList(query),
    );
  });

  it("leaves retries to the shared query policy", () => {
    const client = {} as AdminFinancialDocumentsClient;
    expect(adminInvoicesListQueryOptions(client, {})).not.toHaveProperty(
      "retry",
    );
    expect(adminReceiptsListQueryOptions(client, {})).not.toHaveProperty(
      "retry",
    );
    expect(
      adminInvoiceDetailQueryOptions(client, invoiceId),
    ).not.toHaveProperty("retry");
  });
});

describe("admin receipt list query", () => {
  it("pages receipts with opaque cursors", async () => {
    const listReceipts = vi
      .fn()
      .mockResolvedValueOnce({ items: [], nextCursor: "r-2" })
      .mockResolvedValueOnce({ items: [], nextCursor: null });
    const client = { listReceipts } as unknown as AdminFinancialDocumentsClient;
    const query = { source: "WalletTopUp" as const };
    await cache().fetchInfiniteQuery({
      ...adminReceiptsListQueryOptions(client, query),
      pages: 2,
    });
    expect(listReceipts).toHaveBeenNthCalledWith(
      2,
      { ...query, cursor: "r-2" },
      signal,
    );
    expect(adminFinancialDocumentsKeys.receiptList(query)).toEqual([
      "admin-financial-documents",
      "receipts",
      "list",
      query,
    ]);
  });
});

describe("admin document detail queries", () => {
  it("reads an invoice by id and forwards cancellation", async () => {
    const invoiceDetail = vi.fn().mockResolvedValue({ id: invoiceId });
    const client = {
      invoiceDetail,
    } as unknown as AdminFinancialDocumentsClient;
    await cache().fetchQuery(adminInvoiceDetailQueryOptions(client, invoiceId));
    expect(invoiceDetail).toHaveBeenCalledWith({ invoiceId }, signal);
  });

  it("reads a receipt by its own id", async () => {
    const receiptDetail = vi.fn().mockResolvedValue({ id: receiptId });
    const client = {
      receiptDetail,
    } as unknown as AdminFinancialDocumentsClient;
    const options = adminReceiptDetailQueryOptions(client, receiptId);
    expect(options.enabled).toBe(true);
    await cache().fetchQuery(options);
    expect(receiptDetail).toHaveBeenCalledWith({ receiptId }, signal);
  });

  it.each([undefined, null, "", "not-a-guid", `${receiptId}x`])(
    "never requests a receipt for %j",
    (value) => {
      const receiptDetail = vi.fn();
      const client = {
        receiptDetail,
      } as unknown as AdminFinancialDocumentsClient;
      const options = adminReceiptDetailQueryOptions(client, value);
      expect(options.enabled).toBe(false);
      expect(options.queryFn).toBe(skipToken);
      expect(isFinancialDocumentId(value)).toBe(false);
      expect(receiptDetail).not.toHaveBeenCalled();
    },
  );

  it("disables malformed invoice ids", () => {
    const options = adminInvoiceDetailQueryOptions(
      {} as AdminFinancialDocumentsClient,
      "inv-real-123",
    );
    expect(options.enabled).toBe(false);
    expect(options.queryFn).toBe(skipToken);
  });
});

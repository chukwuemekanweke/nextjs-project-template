import type { FinancialDocumentsClient } from "@template/api-client/financial-documents";
import { QueryClient, hashKey, skipToken } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { financialDocumentsKeys } from "./financial-documents.keys";
import {
  customerInvoiceDetailQueryOptions,
  customerInvoicesListQueryOptions,
  nextInvoiceDetailPoll,
} from "./financial-documents.queries";

const invoiceId = "01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f";
const cache = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe("customer financial document queries", () => {
  it("isolates list and detail caches by billing owner", () => {
    const stakeholder = {
      billingAccountOwnerType: "Stakeholder" as const,
      limit: 20,
    };
    const tenant = {
      ...stakeholder,
      billingAccountOwnerType: "Tenant" as const,
    };
    expect(hashKey(financialDocumentsKeys.invoiceList(stakeholder))).not.toBe(
      hashKey(financialDocumentsKeys.invoiceList(tenant)),
    );
    expect(
      financialDocumentsKeys.invoiceDetail("Stakeholder", invoiceId),
    ).not.toEqual(financialDocumentsKeys.invoiceDetail("Tenant", invoiceId));
  });

  it("requests exactly the URL cursor page and keeps the previous page as placeholder", async () => {
    const listInvoices = vi
      .fn()
      .mockResolvedValue({ items: [], nextCursor: null });
    const client = { listInvoices } as unknown as FinancialDocumentsClient;
    const query = {
      billingAccountOwnerType: "Stakeholder" as const,
      cursor: "opaque-2",
      limit: 20,
    };
    const options = customerInvoicesListQueryOptions(client, query);
    await cache().fetchQuery(options);
    expect(listInvoices).toHaveBeenCalledWith(query, {
      signal: expect.any(AbortSignal),
    });
    expect(options.placeholderData).toBeDefined();
  });

  it("never requests a malformed detail id", () => {
    const options = customerInvoiceDetailQueryOptions(
      {} as FinancialDocumentsClient,
      "Stakeholder",
      "not-an-id",
    );
    expect(options.enabled).toBe(false);
    expect(options.queryFn).toBe(skipToken);
  });

  it("polls only processing invoice states and stops at the bound", () => {
    const state = (availability: string, dataUpdateCount = 1) => ({
      data: { payment: { availability } },
      dataUpdateCount,
      status: "success" as const,
    });
    expect(
      nextInvoiceDetailPoll(state("PaymentInProgress"), {
        intervalMs: 10,
        maxPolls: 2,
      }),
    ).toBe(10);
    expect(
      nextInvoiceDetailPoll(state("SettlementPending", 2), {
        intervalMs: 10,
        maxPolls: 2,
      }),
    ).toBe(false);
    expect(nextInvoiceDetailPoll(state("AutomaticCollection"))).toBe(false);
  });
});

import { ApiError } from "@template/api-client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Live invoice and receipt compositions with mocked query hooks: the URL
 * drives the list query, cursor pages are flattened in backend order,
 * failures show their state (never sample data) and the nested receipt page
 * reads the receipt by its own id only once the invoice names it.
 */

const hooks = vi.hoisted(() => ({
  currencies: vi.fn(),
  invoice: vi.fn(),
  invoices: vi.fn(),
  permissions: vi.fn(),
  receipt: vi.fn(),
}));
const navigation = vi.hoisted(() => ({
  params: new URLSearchParams(),
  replace: vi.fn(),
}));

vi.mock("@template/api-react/admin-financial-documents", async (original) => ({
  ...(await original<
    typeof import("@template/api-react/admin-financial-documents")
  >()),
  useAdminPdfRequest: () => ({}),
  useAdminInvoiceDetail: hooks.invoice,
  useAdminInvoicesList: hooks.invoices,
  useAdminReceiptDetail: hooks.receipt,
}));
vi.mock("@template/api-react/authentication", () => ({
  useCurrentPermissions: hooks.permissions,
}));
vi.mock("@template/api-react/reference-data", () => ({
  useCurrencies: hooks.currencies,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/invoices",
  useRouter: () => ({ push: vi.fn(), replace: navigation.replace }),
  useSearchParams: () => navigation.params,
}));
vi.mock("@/config/env", () => ({
  branding: { portals: { admin: "Admin Portal" }, productName: "Template" },
}));

const screens = vi.hoisted(() => ({
  detail: vi.fn(),
  list: vi.fn(),
  receipt: vi.fn(),
}));
vi.mock("./invoices-list", async (original) => {
  const actual = await original<typeof import("./invoices-list")>();
  return {
    InvoicesScreen: (props: Parameters<typeof actual.InvoicesScreen>[0]) => {
      screens.list(props);
      return actual.InvoicesScreen(props);
    },
  };
});
vi.mock("./invoice-detail", async (original) => {
  const actual = await original<typeof import("./invoice-detail")>();
  return {
    InvoiceDetailScreen: (
      props: Parameters<typeof actual.InvoiceDetailScreen>[0],
    ) => {
      screens.detail(props);
      return actual.InvoiceDetailScreen(props);
    },
  };
});
vi.mock("./invoice-receipt", async (original) => {
  const actual = await original<typeof import("./invoice-receipt")>();
  return {
    InvoiceReceiptScreen: (
      props: Parameters<typeof actual.InvoiceReceiptScreen>[0],
    ) => {
      screens.receipt(props);
      return actual.InvoiceReceiptScreen(props);
    },
  };
});

import {
  AdminInvoiceDetailLive,
  AdminInvoiceReceiptLive,
  AdminInvoicesLive,
} from "./admin-invoices-live";
import {
  FIXTURE_INVOICE_ID,
  FIXTURE_PAYMENT_ID,
  FIXTURE_RECEIPT_ID,
  FIXTURE_SOURCE_PAYMENT_ID,
  FIXTURE_SUBSCRIPTION_ID,
  FIXTURE_TENANT_ID,
  fixtureDraftInvoiceResponse,
  fixtureInvoiceResponse,
  fixtureInvoiceSummaryResponse,
  fixtureReceiptResponse,
} from "./invoices-api.preview.fixtures";

type Props = Record<string, unknown> & {
  state: Record<string, unknown> & { state: string };
};
const lastProps = (spy: ReturnType<typeof vi.fn>) =>
  spy.mock.calls.at(-1)![0] as Props;
const render = (node: React.ReactNode) =>
  renderToStaticMarkup(node).replace(/ /g, " ");

const error = (kind: "forbidden" | "not-found" | "server", status: number) =>
  new ApiError({ kind, safeMessage: `Failure ${status}.`, status });

const settled = (data: unknown) => ({
  data,
  error: null,
  isError: false,
  isPending: false,
  refetch: vi.fn(),
});
const pending = () => ({
  data: undefined,
  error: null,
  isError: false,
  isPending: true,
  refetch: vi.fn(),
});
const failed = (cause: unknown, data?: unknown) => ({
  data,
  error: cause,
  isError: true,
  isPending: false,
  refetch: vi.fn(),
});

const listResult = (
  pages: { items: unknown[]; nextCursor: string | null }[] | undefined,
  extra: Record<string, unknown> = {},
) => ({
  data: pages ? { pageParams: [], pages } : undefined,
  error: null,
  fetchNextPage: vi.fn(),
  hasNextPage: Boolean(pages?.at(-1)?.nextCursor),
  isError: false,
  isFetchNextPageError: false,
  isFetchingNextPage: false,
  isPending: !pages,
  refetch: vi.fn(),
  ...extra,
});

const ID_B = "01938a52-6f1e-7c2a-9d4b-00000000000b";
const ID_C = "01938a52-6f1e-7c2a-9d4b-00000000000c";

beforeEach(() => {
  vi.clearAllMocks();
  navigation.params = new URLSearchParams();
  hooks.currencies.mockReturnValue(
    settled([
      {
        currencyCode: "NGN",
        currencyId: "c1",
        decimalPlaces: 2,
        isActive: true,
        name: "Naira",
      },
      {
        currencyCode: "GHS",
        currencyId: "c2",
        decimalPlaces: 2,
        isActive: false,
        name: "Cedi",
      },
    ]),
  );
  hooks.permissions.mockReturnValue({ data: undefined });
  hooks.invoices.mockReturnValue(listResult(undefined));
  hooks.invoice.mockReturnValue(pending());
  hooks.receipt.mockReturnValue(pending());
});

describe("AdminInvoicesLive", () => {
  it("shows the first page loading, with unavailable KPIs and no pager", () => {
    const markup = render(<AdminInvoicesLive />);
    const props = lastProps(screens.list);
    expect(props.state).toEqual({ state: "loading" });
    expect(markup.match(/data-state="unavailable"/g)).toHaveLength(4);
    expect(markup).toContain(
      "Invoice aggregate reporting is not available yet.",
    );
    expect(markup).not.toContain("data-data-source");
  });

  it("queries the URL filters with the default sort and no cursor", () => {
    navigation.params = new URLSearchParams(
      "status=Issued&issued=custom&from=2026-10-01&to=2026-10-31&currency=NGN&source=SubscriptionRenewal&sort=Total:Ascending&number=INV&customer=Ada&cursor=stale&page=2",
    );
    render(<AdminInvoicesLive />);
    expect(hooks.invoices).toHaveBeenCalledWith({
      currencyCode: "NGN",
      customer: "Ada",
      issuedFromUtc: "2026-10-01T00:00:00Z",
      issuedToUtc: "2026-11-01T00:00:00.000Z",
      limit: 20,
      number: "INV",
      sortBy: "Total",
      sortDirection: "Ascending",
      sourceType: "SubscriptionRenewal",
      status: "Issued",
    });
  });

  it("lists drafts without an implicit issue-date limit", () => {
    navigation.params = new URLSearchParams("status=Draft&issued=30d");
    hooks.invoices.mockReturnValue(
      listResult([
        {
          items: [
            fixtureInvoiceSummaryResponse({
              displayStatus: "Draft",
              issuedAtUtc: null,
              number: null,
              status: "Draft",
            }),
          ],
          nextCursor: null,
        },
      ]),
    );
    const markup = render(<AdminInvoicesLive />);
    const query = hooks.invoices.mock.calls.at(-1)![0] as Record<
      string,
      unknown
    >;
    expect(query.status).toBe("Draft");
    expect(query.issuedFromUtc).toBeUndefined();
    expect(markup).toContain("Draft · no number");
    expect(markup).toContain("Not issued");
    expect(markup).toContain(
      "Drafts have no issue date, so the issue-date filter does not apply.",
    );
    expect(markup).toContain("Not applicable to drafts");
    // The issue-date choice is kept for when a non-draft status returns.
    expect((lastProps(screens.list).filters as { range: string }).range).toBe(
      "30d",
    );
  });

  it("sends no issue-date bounds for drafts, even with a custom range", () => {
    navigation.params = new URLSearchParams(
      "status=Draft&issued=custom&from=2026-10-01&to=2026-10-31",
    );
    render(<AdminInvoicesLive />);
    const query = hooks.invoices.mock.calls.at(-1)![0] as Record<
      string,
      unknown
    >;
    expect(query.issuedFromUtc).toBeUndefined();
    expect(query.issuedToUtc).toBeUndefined();
    expect(lastProps(screens.list).filters).toMatchObject({
      from: "2026-10-01",
      range: "custom",
      to: "2026-10-31",
    });
  });

  it("never sends an incomplete or reversed custom range, nor substitutes one", () => {
    navigation.params = new URLSearchParams("issued=7d");
    render(<AdminInvoicesLive />);
    const props = lastProps(screens.list);
    const filters = props.filters as Record<string, string>;
    const change = props.onFiltersChange as (next: unknown) => void;
    change({ ...filters, from: "", range: "custom", to: "" });
    change({ ...filters, from: "2026-10-01", range: "custom", to: "" });
    change({
      ...filters,
      from: "2026-10-31",
      range: "custom",
      to: "2026-10-01",
    });
    expect(navigation.replace).not.toHaveBeenCalled();
    change({
      ...filters,
      from: "2026-10-01",
      range: "custom",
      to: "2026-10-31",
    });
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/invoices?from=2026-10-01&issued=custom&to=2026-10-31",
      { scroll: false },
    );
  });

  it("restores an applied custom range from the URL as a half-open UTC query", () => {
    navigation.params = new URLSearchParams(
      "issued=custom&from=2026-10-01&to=2026-10-01",
    );
    render(<AdminInvoicesLive />);
    expect(hooks.invoices).toHaveBeenLastCalledWith(
      expect.objectContaining({
        issuedFromUtc: "2026-10-01T00:00:00Z",
        issuedToUtc: "2026-10-02T00:00:00.000Z",
      }),
    );
  });

  it("flattens pages in backend order, deduplicates by id and offers Load More", () => {
    const a = fixtureInvoiceSummaryResponse({ total: "12500.50" });
    const b = fixtureInvoiceSummaryResponse({
      id: ID_B,
      number: "FIX-INV-0002",
    });
    const c = fixtureInvoiceSummaryResponse({
      id: ID_C,
      number: "FIX-INV-0001",
    });
    const result = listResult([
      { items: [a, b], nextCursor: "opaque-2" },
      { items: [b, c], nextCursor: "opaque-3" },
    ]);
    hooks.invoices.mockReturnValue(result);
    const markup = render(<AdminInvoicesLive />);
    const props = lastProps(screens.list);
    const rows = (props.state as unknown as { rows: { id: string }[] }).rows;
    expect(rows.map((row) => row.id)).toEqual([FIXTURE_INVOICE_ID, ID_B, ID_C]);
    expect(props.hasNextPage).toBe(true);
    expect(markup).toContain("Load more invoices");
    expect(markup).toContain("NGN 12,500.50");
    expect(markup).not.toContain("Showing");
    (props.onLoadMore as () => void)();
    expect(result.fetchNextPage).toHaveBeenCalledTimes(1);
    expect(
      (props.detailHref as (row: { id: string }) => string)(rows[0]!),
    ).toBe(`/invoices/${FIXTURE_INVOICE_ID}`);
  });

  it("reports the final page, empty results and incremental loading", () => {
    hooks.invoices.mockReturnValue(
      listResult([
        { items: [fixtureInvoiceSummaryResponse()], nextCursor: null },
      ]),
    );
    expect(render(<AdminInvoicesLive />)).toContain("All invoices loaded");
    hooks.invoices.mockReturnValue(
      listResult(
        [{ items: [fixtureInvoiceSummaryResponse()], nextCursor: "n" }],
        {
          isFetchingNextPage: true,
        },
      ),
    );
    render(<AdminInvoicesLive />);
    expect(lastProps(screens.list).loadingMore).toBe(true);
    hooks.invoices.mockReturnValue(
      listResult([{ items: [], nextCursor: null }]),
    );
    expect(render(<AdminInvoicesLive />)).toContain("No invoices yet");
  });

  it("keeps loaded rows when a further page fails and retries it", () => {
    const result = listResult(
      [{ items: [fixtureInvoiceSummaryResponse()], nextCursor: "n" }],
      {
        error: error("server", 500),
        isError: true,
        isFetchNextPageError: true,
      },
    );
    hooks.invoices.mockReturnValue(result);
    const markup = render(<AdminInvoicesLive />);
    const props = lastProps(screens.list);
    expect(props.state.state).toBe("ready");
    expect(props.loadMoreError).toBe(
      "The next invoice page could not be loaded.",
    );
    expect(markup).toContain("Retry loading more");
    (props.onLoadMore as () => void)();
    expect(result.fetchNextPage).toHaveBeenCalled();
  });

  it("shows forbidden instead of cached rows and a general failure as an error", () => {
    hooks.invoices.mockReturnValue(
      listResult(
        [{ items: [fixtureInvoiceSummaryResponse()], nextCursor: null }],
        {
          error: error("forbidden", 403),
          isError: true,
        },
      ),
    );
    const markup = render(<AdminInvoicesLive />);
    expect(lastProps(screens.list).state).toMatchObject({
      permission: "financial-documents.read",
      state: "forbidden",
    });
    expect(markup).not.toContain("FIX-INV-0142");

    hooks.invoices.mockReturnValue(
      listResult(undefined, {
        error: error("server", 500),
        isError: true,
        isPending: false,
      }),
    );
    render(<AdminInvoicesLive />);
    expect(lastProps(screens.list).state).toEqual({
      message: "Failure 500.",
      state: "error",
    });
  });

  it("resets the cursor sequence by navigating to the new filters and sort", () => {
    navigation.params = new URLSearchParams("status=Paid");
    render(<AdminInvoicesLive />);
    const props = lastProps(screens.list);
    const filters = props.filters as Record<string, string>;
    const change = props.onFiltersChange as (next: unknown) => void;
    change({ ...filters, status: "Void" });
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/invoices?status=Void",
      {
        scroll: false,
      },
    );
    change({ ...filters, sort: "DueAt:Ascending" });
    expect(navigation.replace).toHaveBeenLastCalledWith(
      "/invoices?sort=DueAt%3AAscending&status=Paid",
      { scroll: false },
    );
    change({ ...filters, status: "" });
    expect(navigation.replace).toHaveBeenLastCalledWith("/invoices", {
      scroll: false,
    });
  });

  it("offers directory currencies, keeping historical ones", () => {
    render(<AdminInvoicesLive />);
    expect(lastProps(screens.list).currencyOptions).toEqual({
      options: [
        { label: "NGN", value: "NGN" },
        { label: "GHS (inactive)", value: "GHS" },
      ],
      state: "ready",
    });
  });

  it("links rows back to the filtered list", () => {
    navigation.params = new URLSearchParams("status=Paid");
    hooks.invoices.mockReturnValue(
      listResult([
        { items: [fixtureInvoiceSummaryResponse()], nextCursor: null },
      ]),
    );
    const markup = render(<AdminInvoicesLive />);
    expect(markup).toContain(
      `href="/invoices/${FIXTURE_INVOICE_ID}?returnTo=%2Finvoices%3Fstatus%3DPaid"`,
    );
  });
});

describe("AdminInvoiceDetailLive", () => {
  it("renders the authoritative invoice with related links and safe return", () => {
    navigation.params = new URLSearchParams("returnTo=/invoices?status=Paid");
    hooks.invoice.mockReturnValue(settled(fixtureInvoiceResponse()));
    const markup = render(
      <AdminInvoiceDetailLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(hooks.invoice).toHaveBeenCalledWith(FIXTURE_INVOICE_ID);
    expect(markup).toMatch(/<h1[^>]*>FIX-INV-0142<\/h1>/);
    expect(markup).toContain("NGN 12,500.50");
    expect(markup).toContain(`href="/payments/${FIXTURE_PAYMENT_ID}"`);
    expect(markup).toContain(
      `href="/subscriptions/${FIXTURE_SUBSCRIPTION_ID}"`,
    );
    expect(markup).toContain(
      `href="/invoices/${FIXTURE_INVOICE_ID}/receipt?returnTo=%2Finvoices%3Fstatus%3DPaid"`,
    );
    expect(markup).toContain('href="/invoices?status=Paid"');
    expect(markup).not.toContain('href="/users/');
    expect(markup).not.toContain("data-document-watermark");
    expect(markup).not.toContain("data-data-source");
    expect(markup).toMatch(/disabled=""[^>]*>.*Resend to customer/);
    expect(markup).not.toContain("Download PDF");
    expect(markup).toContain("Document milestones");
    expect(markup).toContain("A complete change history is not available.");
  });

  it("rejects an external return destination", () => {
    navigation.params = new URLSearchParams(
      "returnTo=https://evil.example/invoices",
    );
    hooks.invoice.mockReturnValue(settled(fixtureInvoiceResponse()));
    render(<AdminInvoiceDetailLive invoiceId={FIXTURE_INVOICE_ID} />);
    expect(lastProps(screens.detail).backHref).toBe("/invoices");
  });

  it("hides related links the caller's known permissions do not grant", () => {
    hooks.permissions.mockReturnValue({
      data: {
        isAdminPortalEligible: true,
        permissions: ["financial-documents.read"],
        roles: ["SupportAgent"],
      },
    });
    hooks.invoice.mockReturnValue(settled(fixtureInvoiceResponse()));
    const markup = render(
      <AdminInvoiceDetailLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(markup).toContain("Email PDF");
    expect(hooks.permissions).toHaveBeenCalledWith({ enabled: false });
    expect(markup).not.toContain('href="/payments/');
    expect(markup).not.toContain('href="/subscriptions/');
    expect(markup).toContain(`href="/invoices/${FIXTURE_INVOICE_ID}/receipt"`);
  });

  it.each([{ number: null }, { status: "Draft", displayStatus: "Draft" }])(
    "hides PDF for an ineligible invoice %j",
    (overrides) => {
      hooks.permissions.mockReturnValue({
        data: {
          isAdminPortalEligible: true,
          permissions: ["financial-documents.read"],
        },
      });
      hooks.invoice.mockReturnValue(
        settled({ ...fixtureInvoiceResponse(), ...overrides }),
      );
      expect(
        render(<AdminInvoiceDetailLive invoiceId={FIXTURE_INVOICE_ID} />),
      ).not.toContain("Email PDF");
    },
  );
  it("marks a draft and its missing snapshots, without a receipt link", () => {
    hooks.invoice.mockReturnValue(settled(fixtureDraftInvoiceResponse()));
    const markup = render(
      <AdminInvoiceDetailLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(markup).toMatch(/<h1[^>]*>Draft invoice<\/h1>/);
    expect(markup).toContain("DRAFT — NOT AN ISSUED INVOICE");
    expect(markup).toContain("data-missing-snapshots");
    expect(markup).toContain("Not assigned (draft)");
    expect(markup).not.toContain("/receipt");
    expect(markup).toMatch(/disabled=""[^>]*>Issue invoice/);
  });

  it("states that a paid invoice's receipt is not issued yet", () => {
    hooks.invoice.mockReturnValue(
      settled(fixtureInvoiceResponse({ receipt: null })),
    );
    const markup = render(
      <AdminInvoiceDetailLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(markup).toContain("Receipt not issued yet");
    expect(markup).not.toContain("/receipt");
  });

  it.each([
    ["not-a-guid", pending(), "notFound"],
    [FIXTURE_INVOICE_ID, failed(error("not-found", 404)), "notFound"],
    [
      FIXTURE_INVOICE_ID,
      failed(error("forbidden", 403), fixtureInvoiceResponse()),
      "forbidden",
    ],
    [FIXTURE_INVOICE_ID, failed(error("server", 503)), "error"],
    [FIXTURE_INVOICE_ID, pending(), "loading"],
  ])("maps %s to %s", (invoiceId, result, expected) => {
    hooks.invoice.mockReturnValue(result);
    const markup = render(<AdminInvoiceDetailLive invoiceId={invoiceId} />);
    expect(lastProps(screens.detail).state.state).toBe(expected);
    expect(markup).not.toContain("<article");
  });
});

describe("invoice response identity", () => {
  it("refuses an invoice response for another invoice id", () => {
    hooks.invoice.mockReturnValue(
      settled(fixtureInvoiceResponse({ id: ID_B })),
    );
    const markup = render(
      <AdminInvoiceDetailLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(lastProps(screens.detail).state).toEqual({
      message:
        "The invoice returned does not match the requested invoice, so it is not shown.",
      state: "error",
    });
    expect(markup).not.toContain("<article");
    expect(markup).not.toContain("FIX-INV-0142");
  });

  it("matches identifiers without regard to letter case", () => {
    hooks.invoice.mockReturnValue(settled(fixtureInvoiceResponse()));
    render(
      <AdminInvoiceDetailLive invoiceId={FIXTURE_INVOICE_ID.toUpperCase()} />,
    );
    expect(lastProps(screens.detail).state.state).toBe("ready");
  });
});

describe("AdminInvoiceReceiptLive", () => {
  const invoice = () => settled(fixtureInvoiceResponse());

  it("reads the invoice by route id and the receipt by its own id", () => {
    hooks.invoice.mockReturnValue(invoice());
    hooks.receipt.mockReturnValue(
      settled(fixtureReceiptResponse({ amountReceived: "9000.25" })),
    );
    const markup = render(
      <AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(hooks.invoice).toHaveBeenCalledWith(FIXTURE_INVOICE_ID);
    expect(hooks.receipt).toHaveBeenCalledWith(FIXTURE_RECEIPT_ID);
    expect(markup).toMatch(/<h1[^>]*>FIX-RCT-0142<\/h1>/);
    expect(markup).toContain("NGN 9,000.25");
    expect(markup).toContain("Fixture Receipt Payer");
    expect(markup).not.toContain("data-document-watermark");
    expect(markup).toContain(`href="/invoices/${FIXTURE_INVOICE_ID}"`);
  });

  it("does not request a receipt the invoice does not name", () => {
    hooks.invoice.mockReturnValue(
      settled(fixtureInvoiceResponse({ receipt: null })),
    );
    hooks.receipt.mockReturnValue(pending());
    const markup = render(
      <AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(hooks.receipt).toHaveBeenCalledWith(undefined);
    expect(lastProps(screens.receipt).state.state).toBe("unavailable");
    expect(markup).toContain(
      "No receipt has been issued for this invoice yet.",
    );
    expect(markup).toContain("Check again");
    expect(markup).not.toContain("<article");
  });

  it("never reads a receipt for a failed invoice read", () => {
    hooks.invoice.mockReturnValue(
      failed(error("forbidden", 403), fixtureInvoiceResponse()),
    );
    const markup = render(
      <AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(hooks.receipt).toHaveBeenCalledWith(null);
    expect(lastProps(screens.receipt)).toMatchObject({
      fallbackLabel: "Invoice",
      state: { state: "forbidden" },
    });
    expect(markup).not.toContain("FIX-RCT-0142");
  });

  it.each([
    [
      "invoice not found",
      failed(error("not-found", 404)),
      pending(),
      "Invoice",
      "notFound",
    ],
    [
      "invoice failure",
      failed(error("server", 500)),
      pending(),
      "Invoice",
      "error",
    ],
    [
      "dependent loading",
      settled(fixtureInvoiceResponse()),
      pending(),
      "Receipt",
      "loading",
    ],
    [
      "receipt not found",
      settled(fixtureInvoiceResponse()),
      failed(error("not-found", 404)),
      "Receipt",
      "notFound",
    ],
    [
      "receipt forbidden",
      settled(fixtureInvoiceResponse()),
      failed(error("forbidden", 403)),
      "Receipt",
      "forbidden",
    ],
    [
      "receipt failure",
      settled(fixtureInvoiceResponse()),
      failed(error("server", 500)),
      "Receipt",
      "error",
    ],
  ])("distinguishes %s", (_, invoiceResult, receiptResult, subject, state) => {
    hooks.invoice.mockReturnValue(invoiceResult);
    hooks.receipt.mockReturnValue(receiptResult);
    render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
    const props = lastProps(screens.receipt);
    expect(props.fallbackLabel).toBe(subject);
    expect(props.state.state).toBe(state);
  });

  it("refuses a receipt that belongs to another invoice", () => {
    hooks.invoice.mockReturnValue(invoice());
    hooks.receipt.mockReturnValue(
      settled(
        fixtureReceiptResponse({ invoice: { id: ID_B, number: "FIX-INV-9" } }),
      ),
    );
    const markup = render(
      <AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(lastProps(screens.receipt).state).toEqual({
      message:
        "This receipt does not match this invoice (invoice backlink), so it is not shown.",
      state: "error",
    });
    expect(markup).not.toContain("<article");
  });

  it.each([
    ["tenant", { tenantId: "1203d9d1-2a6b-48ef-9cc1-000000000000" }],
    [
      "billing account",
      { billingAccountId: "0193a000-0000-7000-8000-0000000000ff" },
    ],
    ["currency", { currencyCode: "GHS" }],
  ])("refuses a receipt with a different %s", (label, overrides) => {
    hooks.invoice.mockReturnValue(invoice());
    hooks.receipt.mockReturnValue(settled(fixtureReceiptResponse(overrides)));
    const markup = render(
      <AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(lastProps(screens.receipt).state).toEqual({
      message: `This receipt does not match this invoice (${label}), so it is not shown.`,
      state: "error",
    });
    expect(markup).not.toContain("<article");
    expect(markup).not.toContain("FIX-RCT-0142");
  });

  it("refuses a receipt paid by another payment than the invoice's settlement", () => {
    hooks.invoice.mockReturnValue(invoice());
    const receipt = fixtureReceiptResponse();
    hooks.receipt.mockReturnValue(
      settled({
        ...receipt,
        payment: { ...receipt.payment, paymentTransactionId: ID_C },
      }),
    );
    render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
    expect(lastProps(screens.receipt).state).toMatchObject({
      message: expect.stringContaining("(settlement payment)"),
      state: "error",
    });
  });

  it("never compares the receipt payment with the originating payment", () => {
    hooks.invoice.mockReturnValue(
      settled(
        fixtureInvoiceResponse({
          sourcePaymentTransactionId: FIXTURE_SOURCE_PAYMENT_ID,
        }),
      ),
    );
    hooks.receipt.mockReturnValue(settled(fixtureReceiptResponse()));
    render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
    expect(lastProps(screens.receipt).state.state).toBe("ready");
  });

  it("accepts an asynchronous receipt when every applicable relationship agrees", () => {
    // No backlink yet and no loaded settlement: the remaining checks hold,
    // and identifiers compare without regard to letter case.
    hooks.invoice.mockReturnValue(
      settled(
        fixtureInvoiceResponse({
          receipt: {
            id: FIXTURE_RECEIPT_ID.toUpperCase(),
            number: "FIX-RCT-0142",
          },
          settlement: null,
        }),
      ),
    );
    hooks.receipt.mockReturnValue(
      settled(
        fixtureReceiptResponse({
          invoice: null,
          invoiceBreakdown: null,
          tenantId: FIXTURE_TENANT_ID.toUpperCase(),
        }),
      ),
    );
    render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
    const props = lastProps(screens.receipt);
    expect(props.state.state).toBe("ready");
    expect(props.linkNotice).toContain("does not reference its invoice yet");
  });

  it("refuses an invoice response for another invoice", () => {
    hooks.invoice.mockReturnValue(
      settled(fixtureInvoiceResponse({ id: ID_B })),
    );
    hooks.receipt.mockReturnValue(settled(fixtureReceiptResponse()));
    const markup = render(
      <AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(lastProps(screens.receipt)).toMatchObject({
      fallbackLabel: "Invoice",
      state: { state: "error" },
    });
    expect(markup).not.toContain("<article");
  });

  describe("retry targets", () => {
    const retry = () => (lastProps(screens.receipt).onRetry as () => void)();

    it("refetches the invoice when the invoice read failed", () => {
      const inv = failed(error("server", 500));
      const rec = pending();
      hooks.invoice.mockReturnValue(inv);
      hooks.receipt.mockReturnValue(rec);
      render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
      retry();
      expect(inv.refetch).toHaveBeenCalledTimes(1);
      expect(rec.refetch).not.toHaveBeenCalled();
    });

    it("refreshes the invoice when it names no receipt", () => {
      const inv = settled(fixtureInvoiceResponse({ receipt: null }));
      const rec = pending();
      hooks.invoice.mockReturnValue(inv);
      hooks.receipt.mockReturnValue(rec);
      render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
      retry();
      expect(inv.refetch).toHaveBeenCalledTimes(1);
      expect(rec.refetch).not.toHaveBeenCalled();
    });

    it("refreshes the invoice, never the idle receipt read, for an invalid reference", () => {
      const inv = settled(
        fixtureInvoiceResponse({
          receipt: { id: "not-a-guid", number: "FIX-RCT-0142" },
        }),
      );
      const rec = pending();
      hooks.invoice.mockReturnValue(inv);
      hooks.receipt.mockReturnValue(rec);
      render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
      expect(lastProps(screens.receipt)).toMatchObject({
        fallbackLabel: "Receipt",
        state: {
          message:
            "The invoice's receipt reference is not valid, so no receipt is shown.",
          state: "error",
        },
      });
      retry();
      expect(inv.refetch).toHaveBeenCalledTimes(1);
      expect(rec.refetch).not.toHaveBeenCalled();
    });

    it("retries only the receipt when the receipt read failed", () => {
      const inv = invoice();
      const rec = failed(error("server", 500));
      hooks.invoice.mockReturnValue(inv);
      hooks.receipt.mockReturnValue(rec);
      render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
      retry();
      expect(rec.refetch).toHaveBeenCalledTimes(1);
      expect(inv.refetch).not.toHaveBeenCalled();
    });

    it("refreshes both records when they disagree", () => {
      const inv = invoice();
      const rec = settled(fixtureReceiptResponse({ currencyCode: "GHS" }));
      hooks.invoice.mockReturnValue(inv);
      hooks.receipt.mockReturnValue(rec);
      render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
      retry();
      expect(inv.refetch).toHaveBeenCalledTimes(1);
      expect(rec.refetch).toHaveBeenCalledTimes(1);
    });
  });

  it("refuses a response for a different receipt id", () => {
    hooks.invoice.mockReturnValue(invoice());
    hooks.receipt.mockReturnValue(
      settled(fixtureReceiptResponse({ id: ID_C })),
    );
    render(<AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />);
    expect(lastProps(screens.receipt).state.state).toBe("error");
  });

  it("shows a receipt without an invoice backlink with an explicit notice", () => {
    hooks.invoice.mockReturnValue(invoice());
    hooks.receipt.mockReturnValue(
      settled(
        fixtureReceiptResponse({ invoice: null, invoiceBreakdown: null }),
      ),
    );
    const markup = render(
      <AdminInvoiceReceiptLive invoiceId={FIXTURE_INVOICE_ID} />,
    );
    expect(lastProps(screens.receipt).state.state).toBe("ready");
    expect(markup).toContain("data-receipt-link-notice");
    expect(markup).toContain("does not reference its invoice yet");
    expect(markup).toContain("No invoice reference");
  });

  it("treats a malformed route id as a missing invoice without reading anything", () => {
    render(<AdminInvoiceReceiptLive invoiceId="demo-invoice-0001" />);
    expect(lastProps(screens.receipt)).toMatchObject({
      fallbackLabel: "Invoice",
      state: { state: "notFound" },
    });
  });
});

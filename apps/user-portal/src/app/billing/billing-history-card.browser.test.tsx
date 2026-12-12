import { ApiError, type ApiClient } from "@template/api-client";
import type {
  BillingHistoryItemResponse,
  GetBillingHistoryQueryParams,
  GetBillingHistoryQueryResponse,
} from "@template/api-client/subscriptions";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { BillingHistoryCard } from "./billing-history-card";

/*
 * Customer billing history (backend PR #116) navigated by opaque cursors.
 * The URL is an in-memory history with back and forward; the wrapper reads
 * `cursor` from it as the billing pages do from their search params.
 */

const url = vi.hoisted(() => {
  let entries = [""];
  let index = 0;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  return {
    back: () => {
      index = Math.max(0, index - 1);
      notify();
    },
    forward: () => {
      index = Math.min(entries.length - 1, index + 1);
      notify();
    },
    get: () => entries[index]!,
    open: (search: string) => {
      entries = [search];
      index = 0;
    },
    push: (href: string) => {
      const search = href.includes("?")
        ? href.slice(href.indexOf("?") + 1)
        : "";
      entries = [...entries.slice(0, index + 1), search];
      index = entries.length - 1;
      notify();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => "/billing/history",
  useRouter: () => ({ push: url.push, replace: url.push }),
  useSearchParams: () =>
    new URLSearchParams(useSyncExternalStore(url.subscribe, url.get, url.get)),
}));

type Reply = GetBillingHistoryQueryResponse | ApiError;

const item = (index: number): BillingHistoryItemResponse => ({
  amount: "1500.50",
  billingPeriodEndUtc: null,
  billingPeriodStartUtc: null,
  createdAtUtc: "2026-11-23T12:00:00Z",
  currencyCode: "NGN",
  invoiceId: null,
  invoiceNumber: null,
  merchantReference: `pay_${index}`,
  paidAtUtc: "2026-11-23T12:05:00Z",
  paymentProviderName: "Bachs",
  paymentStatus: "Succeeded",
  paymentTransactionId: `tx-${index}`,
  planCode: "PRO_MONTHLY",
  planName: "Pro Monthly",
  receiptId: null,
  receiptNumber: null,
  subscriptionId: "subscription-1",
});

const rejected = () =>
  new ApiError({ kind: "validation", safeMessage: "Bad cursor.", status: 400 });

function threePages(params: GetBillingHistoryQueryParams): Reply {
  switch (params.Cursor) {
    case undefined:
      return { items: [item(1)], nextCursor: "c2" };
    case "c2":
      return { items: [item(2)], nextCursor: "c3" };
    case "c3":
      return { items: [item(3)], nextCursor: null };
    default:
      return rejected();
  }
}

function HistoryFromUrl() {
  const cursor = useSearchParams().get("cursor") ?? undefined;
  return <BillingHistoryCard basePath="/billing/history" cursor={cursor} />;
}

function renderCard(reply: (params: GetBillingHistoryQueryParams) => Reply) {
  const getBillingHistory = vi.fn(
    async (params: GetBillingHistoryQueryParams) => {
      const result = reply(params);
      if (result instanceof ApiError) throw result;
      return result;
    },
  );
  const queryClient = createApiQueryClient();
  queryClient.setDefaultOptions({
    ...queryClient.getDefaultOptions(),
    queries: { ...queryClient.getDefaultOptions().queries, retry: false },
  });
  const screen = render(
    <ApiProvider
      apiClient={
        { subscriptions: { getBillingHistory } } as unknown as ApiClient
      }
      queryClient={queryClient}
    >
      <HistoryFromUrl />
    </ApiProvider>,
  );
  const requested = () =>
    getBillingHistory.mock.calls.map(([params]) => params);
  return { requested, screen };
}

beforeEach(() => url.open(""));
afterEach(() => vi.restoreAllMocks());

describe("BillingHistoryCard cursor pagination", () => {
  it("requests the next cursor instead of repeating the first page", async () => {
    const { requested, screen: pending } = renderCard(threePages);
    const screen = await pending;
    await expect.element(screen.getByText("pay_1")).toBeVisible();
    expect(requested()[0]).toEqual({
      BillingAccountOwnerType: "Stakeholder",
      Cursor: undefined,
      Limit: 20,
    });
    await expect.element(screen.getByText("Showing 1 result")).toBeVisible();
    expect(screen.getByText(/\d+ records?/).query()).toBeNull();

    const next = screen.getByRole("button", { name: "Next" });
    const previous = screen.getByRole("button", { name: "Previous" });
    await expect.element(previous).toBeDisabled();
    await next.click();
    await expect.element(screen.getByText("pay_2")).toBeVisible();
    expect(requested().at(-1)).toMatchObject({ Cursor: "c2", Limit: 20 });
    expect(url.get()).toBe("cursor=c2");

    await next.click();
    await expect.element(screen.getByText("pay_3")).toBeVisible();
    await expect.element(next).toBeDisabled();
    for (const params of requested()) {
      expect(Object.keys(params).sort()).toEqual([
        "BillingAccountOwnerType",
        "Cursor",
        "Limit",
      ]);
    }

    await previous.click();
    await expect.element(screen.getByText("pay_2")).toBeVisible();
    expect(url.get()).toBe("cursor=c2");
  });

  it("follows browser back and forward", async () => {
    const screen = await renderCard(threePages).screen;
    await expect.element(screen.getByText("pay_1")).toBeVisible();
    await screen.getByRole("button", { name: "Next" }).click();
    await expect.element(screen.getByText("pay_2")).toBeVisible();

    url.back();
    await expect.element(screen.getByText("pay_1")).toBeVisible();
    url.forward();
    await expect.element(screen.getByText("pay_2")).toBeVisible();
  });

  it("returns a directly opened cursor to the first page", async () => {
    url.open("cursor=c3");
    const { requested, screen: pending } = renderCard(threePages);
    const screen = await pending;
    await expect.element(screen.getByText("pay_3")).toBeVisible();
    await screen.getByRole("button", { name: "Previous" }).click();
    await expect.element(screen.getByText("pay_1")).toBeVisible();
    expect(requested().at(-1)?.Cursor).toBeUndefined();
    expect(url.get()).toBe("");
  });

  it("shows an empty first page without pagination", async () => {
    const screen = await renderCard(() => ({ items: [], nextCursor: null }))
      .screen;
    await expect
      .element(screen.getByText("No billing activity yet."))
      .toBeVisible();
    expect(
      screen.getByRole("navigation", { name: "Pagination" }).query(),
    ).toBeNull();
  });

  it("offers the first page after an empty continuation", async () => {
    url.open("cursor=gone");
    const screen = await renderCard((params) =>
      params.Cursor
        ? { items: [], nextCursor: null }
        : { items: [item(1)], nextCursor: null },
    ).screen;
    await expect
      .element(screen.getByText("No billing activity on this page."))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: "Back to first page" }))
      .toHaveAttribute("href", "/billing/history");
  });

  it("recovers from a rejected cursor without retrying it", async () => {
    url.open("cursor=stale");
    const { requested, screen: pending } = renderCard(threePages);
    const screen = await pending;
    await expect
      .element(screen.getByText("We couldn't load your billing history"))
      .toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: "Back to first page" }))
      .toHaveAttribute("href", "/billing/history");
    expect(requested()).toHaveLength(1);
  });

  it("keeps a first-page error to retry only", async () => {
    const screen = await renderCard(
      () => new ApiError({ kind: "server", safeMessage: "Down.", status: 500 }),
    ).screen;
    await expect
      .element(screen.getByText("We couldn't load your billing history"))
      .toBeVisible();
    expect(
      screen.getByRole("link", { name: "Back to first page" }).query(),
    ).toBeNull();
  });
});

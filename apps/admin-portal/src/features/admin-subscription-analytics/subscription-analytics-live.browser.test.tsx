import { createBrowserApiClient } from "@template/api-client/browser";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { SubscriptionAnalyticsLive } from "./subscription-analytics-live";

/*
 * Drill-downs (CAF-FE-017) through the real browser API client: only
 * same-origin `fetch` is stubbed. A figure opens one records dialog that
 * inherits the dashboard filters, pages through the backend cursor, reads
 * only while open and starts again for another figure.
 */

const navigation = vi.hoisted(() => ({
  params: new URLSearchParams(
    "range=custom&from=2026-11-01&to=2026-11-30&interval=week&owner=Tenant",
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/analytics/subscriptions",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => navigation.params,
}));

const BASE = "/api/v1/admin/subscriptions/analytics";
const BASIC = "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33";
const NGN = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";

type Reply = Readonly<{ status: number; body?: unknown }>;
type Call = Readonly<{ path: string; params: URLSearchParams }>;

const summary = {
  activeSubscriptions: 12,
  cancelAtPeriodEndSubscriptions: 1,
  churnedSubscriptions: 2,
  failedRenewals: 1,
  from: "2026-11-01",
  newSubscriptions: 3,
  pastDueSubscriptions: 0,
  renewalSuccessRate: 90,
  revenues: [],
  snapshotAtUtc: "2026-11-30T23:59:59.9999999+00:00",
  successfulRenewals: 9,
  to: "2026-11-30",
};
const timeline = {
  buckets: [
    {
      activeSubscriptions: 11,
      churnedSubscriptions: 1,
      failedRenewals: 0,
      newSubscriptions: 2,
      periodEnd: "2026-11-01",
      periodStart: "2026-10-26",
      revenues: [],
      successfulRenewals: 4,
    },
    {
      activeSubscriptions: 12,
      churnedSubscriptions: 1,
      failedRenewals: 1,
      newSubscriptions: 1,
      periodEnd: "2026-11-30",
      periodStart: "2026-11-02",
      revenues: [],
      successfulRenewals: 5,
    },
  ],
  interval: "Week",
};

function subscription(index: number) {
  return {
    autoRenew: true,
    billingAccountDisplayName: `Account ${index}`,
    billingAccountId: `acc-${index}`,
    billingAccountOwnerType: "Tenant",
    billingInterval: "Monthly",
    cancelAtPeriodEnd: false,
    cancellationRequestedAtUtc: null,
    cancelledAtUtc: null,
    createdAtUtc: "2026-10-01T00:00:00Z",
    currencyCode: "NGN",
    currencyId: NGN,
    currentPeriodEndUtc: "2026-12-01T00:00:00Z",
    endedAtUtc: null,
    entitlementEndUtc: null,
    entitlementStartUtc: "2026-10-01T00:00:00Z",
    isComplimentary: false,
    nextBillingAtUtc: "2026-12-01T00:00:00Z",
    planCode: "basic",
    planId: BASIC,
    planName: "Basic",
    recurringPrice: 500000,
    stakeholderId: null,
    status: "Active",
    subscriptionId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    tenantId: "t",
    tenantName: "Acme",
  };
}

function subscriptionsPage(
  from: number,
  count: number,
  totalCount: number,
  nextCursor: string | null,
) {
  return {
    from: "2026-11-01",
    items: Array.from({ length: count }, (_, i) => subscription(from + i)),
    metric: "Active",
    nextCursor,
    snapshotAtUtc: summary.snapshotAtUtc,
    status: null,
    to: "2026-11-30",
    totalCount,
  };
}

function stubFetch(replies: Record<string, Reply[]> = {}) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    calls.push({ params: url.searchParams, path: url.pathname });
    const defaults: Record<string, Reply> = {
      [`${BASE}/plans`]: {
        body: {
          plans: [
            {
              percentage: 100,
              planCode: "basic",
              planId: BASIC,
              planName: "Basic",
              subscriptionCount: 12,
            },
          ],
        },
        status: 200,
      },
      [`${BASE}/renewals`]: {
        body: {
          awaitingReconciliationRenewals: 0,
          failedPaymentAttempts: 2,
          failedRenewals: 1,
          pendingRenewals: 0,
          successRate: 90,
          successfulRenewals: 9,
        },
        status: 200,
      },
      [`${BASE}/statuses`]: {
        body: {
          statuses: [
            { percentage: 80, status: "Active", subscriptionCount: 12 },
            { percentage: 20, status: "Expired", subscriptionCount: 3 },
          ],
        },
        status: 200,
      },
      [`${BASE}/summary`]: { body: summary, status: 200 },
      [`${BASE}/timeline`]: { body: timeline, status: 200 },
      "/api/v1/admin/subscription-plans": { body: [], status: 200 },
      "/api/v1/admin/tenants": {
        body: { items: [], nextCursor: null },
        status: 200,
      },
    };
    const reply = replies[url.pathname]?.shift() ??
      defaults[url.pathname] ?? { body: [], status: 200 };
    return new Response(
      reply.body === undefined ? null : JSON.stringify(reply.body),
      {
        headers: {
          "content-type":
            reply.status >= 400
              ? "application/problem+json"
              : "application/json",
        },
        status: reply.status,
      },
    );
  });
  return { calls, fetch };
}

function renderLive(fetch: typeof globalThis.fetch) {
  const apiClient = createBrowserApiClient({
    baseUrl: window.location.origin,
    fetch,
  });
  return render(
    <ApiProvider apiClient={apiClient} queryClient={createApiQueryClient()}>
      <SubscriptionAnalyticsLive />
    </ApiProvider>,
  );
}

const drillCalls = (calls: readonly Call[], name: string) =>
  calls.filter((call) => call.path === `${BASE}/${name}`);
/** A KPI by its selection purpose ("List the active subscriptions"). */
const kpi = (purpose: string) =>
  page.getByRole("button", { name: new RegExp(`— ${purpose}$`) });

afterEach(() => {
  vi.clearAllMocks();
});

describe("subscription analytics drill-downs", () => {
  it("opens a KPI's records with inherited filters and pages through the backend cursor", async () => {
    const { calls, fetch } = stubFetch({
      [`${BASE}/subscriptions`]: [
        { body: subscriptionsPage(1, 10, 12, "cursor-2"), status: 200 },
        { body: subscriptionsPage(11, 2, 12, null), status: 200 },
      ],
    });
    renderLive(fetch);
    await expect
      .element(page.getByText("Subscription status distribution"))
      .toBeVisible();
    // Closed: no record read runs.
    expect(drillCalls(calls, "subscriptions")).toHaveLength(0);

    await kpi("List the active subscriptions").click();
    const dialog = page.getByRole("dialog", { name: "Active subscriptions" });
    await expect
      .element(dialog.getByText("12 matching subscriptions"))
      .toBeVisible();
    await expect
      .element(dialog.getByText("Snapshot: End of 30 Nov 2026 (UTC)"))
      .toBeVisible();
    await expect.element(dialog.getByText("Owner: Tenant")).toBeVisible();
    await expect
      .element(dialog.getByRole("link", { name: /View details/ }).first())
      .toHaveAttribute(
        "href",
        "/subscriptions/00000000-0000-4000-8000-000000000001",
      );
    const [first] = drillCalls(calls, "subscriptions");
    expect(Object.fromEntries(first!.params)).toEqual({
      From: "2026-11-01",
      Limit: "10",
      Metric: "Active",
      OwnerType: "Tenant",
      To: "2026-11-30",
    });

    await dialog.getByRole("button", { name: "Next" }).click();
    await expect
      .element(dialog.getByText("Account 11", { exact: true }))
      .toBeVisible();
    expect(
      drillCalls(calls, "subscriptions").at(-1)!.params.get("Cursor"),
    ).toBe("cursor-2");

    await userEvent.keyboard("{Escape}");
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it("starts again at page one, without the previous rows, for another figure", async () => {
    const { calls, fetch } = stubFetch({
      [`${BASE}/subscriptions`]: [
        { body: subscriptionsPage(1, 10, 12, "cursor-2"), status: 200 },
        { body: subscriptionsPage(11, 2, 12, null), status: 200 },
        { body: subscriptionsPage(0, 0, 0, null), status: 200 },
      ],
    });
    renderLive(fetch);
    await kpi("List the active subscriptions").click();
    const active = page.getByRole("dialog", { name: "Active subscriptions" });
    await active.getByRole("button", { name: "Next" }).click();
    await expect
      .element(active.getByText("Account 11", { exact: true }))
      .toBeVisible();
    await active.getByRole("button", { name: "Close", exact: true }).click();

    await kpi("List the past-due subscriptions").click();
    const pastDue = page.getByRole("dialog", {
      name: "Past-due subscriptions",
    });
    await expect
      .element(
        pastDue.getByText(
          "No past-due subscriptions match the selected filters.",
        ),
      )
      .toBeVisible();
    await expect
      .element(pastDue.getByText("Account 11", { exact: true }))
      .not.toBeInTheDocument();
    const last = drillCalls(calls, "subscriptions").at(-1)!;
    expect(last.params.get("Metric")).toBe("PastDue");
    expect(last.params.has("Cursor")).toBe(false);
  });

  it("opens a status segment and a renewal legend entry", async () => {
    const { calls, fetch } = stubFetch({
      [`${BASE}/subscriptions`]: [
        { body: subscriptionsPage(1, 3, 3, null), status: 200 },
      ],
      [`${BASE}/renewal-records`]: [
        {
          body: {
            from: "2026-11-01",
            items: [],
            nextCursor: null,
            outcome: "Failed",
            to: "2026-11-30",
            totalCount: 0,
          },
          status: 200,
        },
      ],
    });
    renderLive(fetch);
    await page
      .getByRole("button", {
        name: /^Expired · 3 — list expired subscriptions$/,
      })
      .click();
    const expired = page.getByRole("dialog", { name: "Expired subscriptions" });
    await expect.element(expired.getByText("Status: Expired")).toBeVisible();
    expect(
      Object.fromEntries(drillCalls(calls, "subscriptions").at(-1)!.params),
    ).toMatchObject({ Metric: "Status", Status: "Expired" });
    await userEvent.keyboard("{Escape}");

    await page
      .getByRole("button", { name: /^Failed — list every record/ })
      .click();
    const failed = page.getByRole("dialog", { name: "Failed renewals" });
    await expect
      .element(
        failed.getByText("No failed renewals match the selected filters."),
      )
      .toBeVisible();
    expect(
      Object.fromEntries(drillCalls(calls, "renewal-records").at(-1)!.params),
    ).toMatchObject({
      From: "2026-11-01",
      Outcome: "Failed",
      To: "2026-11-30",
    });
  });

  it("opens one timeline bucket, clamped to the reporting period", async () => {
    const { calls, fetch } = stubFetch({
      [`${BASE}/subscriptions`]: [
        { body: subscriptionsPage(1, 1, 1, null), status: 200 },
      ],
    });
    renderLive(fetch);
    await page.getByRole("button", { name: /^26 Oct, Churned: 1$/ }).click();
    const dialog = page.getByRole("dialog", { name: "Churned subscriptions" });
    await expect
      .element(dialog.getByText("1 matching subscription"))
      .toBeVisible();
    expect(
      Object.fromEntries(drillCalls(calls, "subscriptions").at(-1)!.params),
    ).toMatchObject({
      From: "2026-11-01",
      Metric: "Churned",
      To: "2026-11-01",
    });
  });

  it("explains a missing record permission without hiding the totals", async () => {
    const { fetch } = stubFetch({
      [`${BASE}/subscriptions`]: [
        {
          body: {
            code: "forbidden",
            correlationId: "0HN8:42",
            status: 403,
            title: "Forbidden",
          },
          status: 403,
        },
      ],
    });
    renderLive(fetch);
    await kpi("List the new subscriptions").click();
    const dialog = page.getByRole("dialog", { name: "New subscriptions" });
    await expect.element(dialog.getByText("Restricted")).toBeVisible();
    await expect.element(dialog.getByText("subscriptions.read")).toBeVisible();
    await expect.element(dialog.getByText("0HN8:42")).toBeVisible();
    await expect
      .element(dialog.getByRole("button", { name: /try again|retry/i }))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByText("Subscription status distribution"))
      .toBeInTheDocument();
  });
});

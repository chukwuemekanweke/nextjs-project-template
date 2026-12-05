import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import { createBrowserApiClient } from "@template/api-client/browser";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { AllocateLive } from "./allocate-live";
import {
  FIXTURE_PLAN_STANDARD_ID,
  FIXTURE_STAKEHOLDER_ID,
  FIXTURE_TENANT_ID,
} from "./subscriptions-preview.fixtures";

/*
 * Live allocation (CAF-FE-016) through the real browser API client: only
 * same-origin `fetch` is stubbed, so the test sees the BFF paths, bodies and
 * headers the page sends, including the idempotency key across retries.
 */

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ALLOCATIONS = "/api/v1/admin/subscriptions/allocations";
const SUBSCRIPTION_ID = "0d4c8e4a-27a1-4b8e-8f53-3f7d0b5f2c11";

type Reply = Readonly<{ status: number; body?: unknown }> | "network";
type Call = Readonly<{
  body?: Record<string, unknown>;
  code: string | null;
  method: string;
  path: string;
  search: string;
}>;

const plan = {
  code: "STD",
  createdAtUtc: "2026-01-01T00:00:00Z",
  currencyCode: "NGN",
  currencyId: "c",
  id: FIXTURE_PLAN_STANDARD_ID,
  isActive: true,
  name: "Standard",
  prices: [{ billingInterval: "Monthly", price: 500000 }],
};
const allocated = {
  allocationId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
  allocationSource: "AdminAllocation",
  autoRenew: false,
  billingAccountId: "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e",
  entitlementEndUtc: "2027-01-05T10:00:00+00:00",
  entitlementStartUtc: "2026-12-05T10:00:00+00:00",
  planId: FIXTURE_PLAN_STANDARD_ID,
  status: "Active",
  subscriptionId: SUBSCRIPTION_ID,
  tenantId: FIXTURE_TENANT_ID,
};

function stubFetch(replies: Record<string, Reply[]>) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const text = await request.text();
    const url = new URL(request.url);
    calls.push({
      body: text ? (JSON.parse(text) as Record<string, unknown>) : undefined,
      code: request.headers.get(ADMIN_STEP_UP_CODE_HEADER),
      method: request.method,
      path: url.pathname,
      search: url.search,
    });
    const defaults: Record<string, Reply> = {
      "GET /api/v1/admin/subscription-plans": { body: [plan], status: 200 },
      "GET /api/v1/admin/tenants": {
        body: {
          items: [{ id: FIXTURE_TENANT_ID, name: "Acme Ltd" }],
          nextCursor: null,
        },
        status: 200,
      },
    };
    const key = `${request.method} ${url.pathname}`;
    const reply = replies[key]?.shift() ?? defaults[key] ?? { status: 500 };
    if (reply === "network") throw new TypeError("Failed to fetch");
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
      <AllocateLive />
    </ApiProvider>,
  );
}

const stepUpDialog = () =>
  page.getByRole("dialog", { name: "Confirm it's you" });
const allocations = (calls: readonly Call[]) =>
  calls.filter((call) => call.path === ALLOCATIONS);

async function fillTenantAllocation(reason = "Partner launch") {
  await page
    .getByRole("group", { name: "Matching tenants" })
    .getByText("Acme Ltd", { exact: true })
    .click();
  await page.getByRole("combobox", { name: /^Plan/ }).selectOptions("Standard");
  await page.getByRole("textbox", { name: /^Reason/ }).fill(reason);
}

async function reviewAndVerify(code: string) {
  await page.getByRole("button", { name: "Review allocation" }).click();
  await page
    .getByRole("dialog", { name: "Review allocation" })
    .getByRole("button", { name: "Continue" })
    .click();
  await enterCode(code);
}

async function enterCode(code: string) {
  await userEvent.click(stepUpDialog().getByLabelText("Character 1 of 6"));
  await userEvent.keyboard(code);
  await stepUpDialog()
    .getByRole("button", { name: "Allocate subscription" })
    .click();
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("live allocation", () => {
  it("loads tenants and active plans from the BFF, then creates and navigates", async () => {
    const { calls, fetch } = stubFetch({
      [`POST ${ALLOCATIONS}`]: [{ body: allocated, status: 201 }],
    });
    renderLive(fetch);
    await fillTenantAllocation();
    await reviewAndVerify("123456");

    await vi.waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(
        `/subscriptions/${SUBSCRIPTION_ID}?allocation=created`,
      ),
    );
    expect(
      calls.find((call) => call.path === "/api/v1/admin/tenants")?.search,
    ).toBe("?Limit=20");
    expect(
      calls.find((call) => call.path === "/api/v1/admin/subscription-plans")
        ?.search,
    ).toBe("?IsActive=true");
    const [post] = allocations(calls);
    expect(post?.code).toBe("123456");
    expect(post?.body).toEqual({
      allocationSource: "AdminAllocation",
      autoRenew: false,
      billingAccountOwnerType: "Tenant",
      billingInterval: "Monthly",
      idempotencyKey: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      ),
      planId: FIXTURE_PLAN_STANDARD_ID,
      reason: "Partner launch",
      tenantId: FIXTURE_TENANT_ID,
    });
  });

  it("retries an ambiguous network failure once per confirmation with the same key and a fresh code", async () => {
    const { calls, fetch } = stubFetch({
      [`POST ${ALLOCATIONS}`]: ["network", { body: allocated, status: 200 }],
    });
    renderLive(fetch);
    await fillTenantAllocation();
    await reviewAndVerify("111111");
    await expect
      .element(stepUpDialog().getByText(/may not have completed/))
      .toBeVisible();
    // No automatic retry.
    expect(allocations(calls)).toHaveLength(1);

    await enterCode("222222");
    await vi.waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(
        `/subscriptions/${SUBSCRIPTION_ID}?allocation=replayed`,
      ),
    );
    const [first, second] = allocations(calls);
    expect(allocations(calls)).toHaveLength(2);
    expect(second?.body).toEqual(first?.body);
    expect(second?.body?.idempotencyKey).toBe(first?.body?.idempotencyKey);
    expect([first?.code, second?.code]).toEqual(["111111", "222222"]);
  });

  it("uses a new key once the confirmed allocation changes", async () => {
    const { calls, fetch } = stubFetch({
      [`POST ${ALLOCATIONS}`]: [
        { body: { status: 409, title: "Conflict" }, status: 409 },
        { body: allocated, status: 201 },
      ],
    });
    renderLive(fetch);
    await fillTenantAllocation();
    await reviewAndVerify("111111");
    await expect.element(page.getByText(/overlapping period/)).toBeVisible();

    await page
      .getByRole("textbox", { name: /^Reason/ })
      .fill("Partner launch, corrected");
    await reviewAndVerify("222222");
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    const [first, second] = allocations(calls);
    expect(second?.body?.reason).toBe("Partner launch, corrected");
    expect(second?.body?.idempotencyKey).not.toBe(first?.body?.idempotencyKey);
  });

  it("searches users only in the chosen tenant and sends their stakeholder", async () => {
    const { calls, fetch } = stubFetch({
      "GET /api/v1/admin/users": [
        {
          body: {
            items: [
              {
                createdAtUtc: "2026-01-01T00:00:00Z",
                email: "ada@example.test",
                emailConfirmed: true,
                isAdministrativelyLocked: false,
                kyc: null,
                roles: [],
                stakeholder: {
                  avatarUrl: null,
                  firstName: "Ada",
                  isVerified: true,
                  lastName: "Lovelace",
                  stakeholderId: FIXTURE_STAKEHOLDER_ID,
                  tenantId: FIXTURE_TENANT_ID,
                },
                temporaryLockoutEndUtc: null,
                userId: "a1b2c3d4-0000-4000-8000-000000000001",
              },
            ],
            page: 1,
            pageSize: 20,
            totalCount: 1,
            totalPages: 1,
          },
          status: 200,
        },
      ],
      [`POST ${ALLOCATIONS}`]: [{ body: allocated, status: 201 }],
    });
    renderLive(fetch);
    await page.getByRole("radio", { exact: true, name: "User" }).click();
    await fillTenantAllocation();
    await page
      .getByRole("group", { name: "Matching users" })
      .getByText("Ada Lovelace", { exact: true })
      .click();
    await reviewAndVerify("123456");

    await vi.waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    const search = new URLSearchParams(
      calls.find((call) => call.path === "/api/v1/admin/users")?.search,
    );
    expect(search.get("TenantId")).toBe(FIXTURE_TENANT_ID);
    expect(allocations(calls)[0]?.body).toMatchObject({
      billingAccountOwnerType: "Stakeholder",
      stakeholderId: FIXTURE_STAKEHOLDER_ID,
    });
  });

  it("explains a users.read 403 and still allows a tenant allocation", async () => {
    const { fetch } = stubFetch({
      "GET /api/v1/admin/users": [{ body: { status: 403 }, status: 403 }],
    });
    renderLive(fetch);
    await page.getByRole("radio", { exact: true, name: "User" }).click();
    await page
      .getByRole("group", { name: "Matching tenants" })
      .getByText("Acme Ltd", { exact: true })
      .click();
    await expect
      .element(page.getByText(/users\.read permission/))
      .toBeVisible();
    await page.getByRole("radio", { exact: true, name: "Tenant" }).click();
    await expect
      .element(page.getByRole("button", { name: "Review allocation" }))
      .toBeEnabled();
  });

  it("shows the forbidden page when the tenant directory answers 403", async () => {
    const { calls, fetch } = stubFetch({
      "GET /api/v1/admin/tenants": [{ body: { status: 403 }, status: 403 }],
    });
    renderLive(fetch);
    await expect.element(page.getByText("Error 403")).toBeVisible();
    expect(allocations(calls)).toHaveLength(0);
  });
});

import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import { ApiError } from "../client";
import { ADMIN_STEP_UP_CODE_HEADER } from "../index";

const base = "http://api.test";
const subscriptions = `${base}/api/v1/admin/subscriptions`;
const server = setupServer();
const client = () => createApiClient({ baseUrl: base });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const subscriptionId = "0b6f7f2c-8a8f-4b5e-9d1c-6c1e0f2a3b4c";
const tenantId = "7d0f1c2b-3a4e-4f5a-8b6c-9d0e1f2a3b4c";
const planId = "6a1f1b8e-6c1d-4f5e-9a1b-2c3d4e5f6a7b";

describe("admin subscription operations", () => {
  it("lists with backend filter names and the cursor", async () => {
    let url: URL | undefined;
    server.use(
      http.get(subscriptions, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({ items: [], nextCursor: "next" });
      }),
    );
    await expect(
      client().adminSubscriptions.list({
        autoRenew: false,
        billingAccountOwnerType: "Stakeholder",
        cancelAtPeriodEnd: true,
        cursor: "abc",
        limit: 20,
        planId,
        status: "Active",
      }),
    ).resolves.toEqual({ items: [], nextCursor: "next" });
    expect(Object.fromEntries(url?.searchParams ?? [])).toEqual({
      AutoRenew: "false",
      BillingAccountOwnerType: "Stakeholder",
      CancelAtPeriodEnd: "true",
      Cursor: "abc",
      Limit: "20",
      PlanId: planId,
      Status: "Active",
    });
  });

  it("reads a detail with a bounded history", async () => {
    let url: URL | undefined;
    server.use(
      http.get(`${subscriptions}/:id`, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({ historyLimit: 25 });
      }),
    );
    await client().adminSubscriptions.detail(
      { subscriptionId },
      { historyLimit: 25 },
    );
    expect(url?.pathname).toBe(`/api/v1/admin/subscriptions/${subscriptionId}`);
    expect(url?.searchParams.get("HistoryLimit")).toBe("25");
  });

  it("posts lifecycle actions to their own endpoints with caller headers", async () => {
    const calls: Array<{ path: string; body: unknown; code: string | null }> =
      [];
    const record =
      (status = 200) =>
      async ({ request }: { request: Request }) => {
        calls.push({
          body: await request.json(),
          code: request.headers.get(ADMIN_STEP_UP_CODE_HEADER),
          path: new URL(request.url).pathname.split("/").at(-1) ?? "",
        });
        return HttpResponse.json(
          status === 202
            ? { status: 1, purchaseId: "p", paymentTransactionId: "t" }
            : { status: "Cancelled", subscriptionId },
          { status },
        );
      };
    server.use(
      http.post(`${subscriptions}/:id/immediate-cancellation`, record()),
      http.post(`${subscriptions}/:id/cancellation-at-period-end`, record()),
      http.post(
        `${subscriptions}/:id/purchase-fulfillment-retries`,
        record(202),
      ),
    );
    const headers = { [ADMIN_STEP_UP_CODE_HEADER]: "123456" };
    const body = { reason: "Fraud", tenantId };
    await client().adminSubscriptions.cancelImmediately(
      { subscriptionId },
      body,
      { headers },
    );
    await client().adminSubscriptions.cancelAtPeriodEnd(
      { subscriptionId },
      body,
      { headers },
    );
    await expect(
      client().adminSubscriptions.retryPurchaseFulfillment(
        { subscriptionId },
        { tenantId },
        { headers },
      ),
    ).resolves.toMatchObject({ status: 1 });
    expect(calls).toEqual([
      { body, code: "123456", path: "immediate-cancellation" },
      { body, code: "123456", path: "cancellation-at-period-end" },
      {
        body: { tenantId },
        code: "123456",
        path: "purchase-fulfillment-retries",
      },
    ]);
  });

  it("normalizes an invalid lifecycle transition", async () => {
    server.use(
      http.post(`${subscriptions}/:id/immediate-cancellation`, () =>
        HttpResponse.json(
          { status: 409, title: "Subscription cannot be cancelled." },
          { status: 409 },
        ),
      ),
    );
    const error = await client()
      .adminSubscriptions.cancelImmediately(
        { subscriptionId },
        { reason: "x", tenantId },
      )
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: "conflict", status: 409 });
  });
});

describe("admin subscription allocation", () => {
  const allocations = `${subscriptions}/allocations`;
  const stakeholderId = "3c2b1a0f-9e8d-4c7b-a6f5-e4d3c2b1a0f9";
  const idempotencyKey = "5f0c8b9e-2a7d-4c1e-9b3f-8d6a4e2c1b0a";
  const allocated = {
    allocationId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
    allocationSource: "AdminAllocation",
    autoRenew: false,
    billingAccountId: "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e",
    entitlementEndUtc: "2027-01-05T10:00:00+00:00",
    entitlementStartUtc: "2026-12-05T10:00:00+00:00",
    planId,
    status: "Active",
    subscriptionId,
    tenantId,
  };

  it("exposes the verified endpoint and step-up operation", async () => {
    const { adminSubscriptionStepUpOperations, adminSubscriptionsOperations } =
      await import("./contracts");
    expect(adminSubscriptionsOperations.allocate).toEqual({
      method: "POST",
      path: "/api/v1/admin/subscriptions/allocations",
    });
    expect(adminSubscriptionStepUpOperations.allocate).toBe(
      "admin.subscriptions.allocate",
    );
  });

  it("posts a tenant-owned allocation without a stakeholder and reports 201", async () => {
    let sent: unknown;
    let code: string | null = null;
    server.use(
      http.post(allocations, async ({ request }) => {
        sent = await request.json();
        code = request.headers.get(ADMIN_STEP_UP_CODE_HEADER);
        return HttpResponse.json(allocated, { status: 201 });
      }),
    );
    const statuses: number[] = [];
    const request = {
      allocationSource: "AdminAllocation",
      autoRenew: false,
      billingAccountOwnerType: "Tenant",
      billingInterval: "Monthly",
      idempotencyKey,
      planId,
      reason: "Partner launch",
      tenantId,
    } as const;
    await expect(
      client().adminSubscriptions.allocate(request, {
        headers: { [ADMIN_STEP_UP_CODE_HEADER]: "123456" },
        onResponse: (response) => statuses.push(response.status),
      }),
    ).resolves.toEqual(allocated);
    expect(sent).toEqual(request);
    expect(sent).not.toHaveProperty("stakeholderId");
    expect(code).toBe("123456");
    expect(statuses).toEqual([201]);
  });

  it("posts a stakeholder-owned allocation with dates and reports a 200 replay", async () => {
    let sent: unknown;
    server.use(
      http.post(allocations, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(allocated, { status: 200 });
      }),
    );
    const statuses: number[] = [];
    const request = {
      allocationSource: "AdminAllocation",
      billingAccountOwnerType: "Stakeholder",
      billingInterval: "Yearly",
      endAtUtc: "2027-06-01T00:00:00.000Z",
      idempotencyKey,
      planId,
      reason: "Support credit",
      stakeholderId,
      startAtUtc: "2027-01-01T00:00:00.000Z",
      tenantId,
    } as const;
    await client().adminSubscriptions.allocate(request, {
      onResponse: (response) => statuses.push(response.status),
    });
    expect(sent).toEqual(request);
    expect(statuses).toEqual([200]);
  });

  it("normalizes an entitlement conflict without a success status", async () => {
    server.use(
      http.post(allocations, () =>
        HttpResponse.json(
          { detail: "overlapping", status: 409, title: "Conflict" },
          { status: 409 },
        ),
      ),
    );
    const statuses: number[] = [];
    const error = await client()
      .adminSubscriptions.allocate(
        {
          allocationSource: "AdminAllocation",
          billingAccountOwnerType: "Tenant",
          idempotencyKey,
          planId,
          reason: "x",
          tenantId,
        },
        { onResponse: (response) => statuses.push(response.status) },
      )
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({ kind: "conflict", status: 409 });
    expect(statuses).toEqual([]);
  });
});

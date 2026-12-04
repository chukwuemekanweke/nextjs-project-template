import { ADMIN_STEP_UP_CODE_HEADER, ApiError } from "@template/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const stub = vi.hoisted(() => ({
  calls: [] as Array<{ name: string; args: unknown[] }>,
  write: null as null | (() => Promise<unknown>),
}));

vi.mock("@/lib/server-api", () => {
  const record =
    (name: string, result: () => Promise<unknown>) =>
    (...args: unknown[]) => {
      stub.calls.push({ args, name });
      return result();
    };
  const write = (value: unknown) => () =>
    stub.write?.() ?? Promise.resolve(value);
  return {
    createAppServerApiClient: async () => ({
      adminSubscriptions: {
        cancelAtPeriodEnd: record(
          "cancelAtPeriodEnd",
          write({ status: "Active" }),
        ),
        cancelImmediately: record(
          "cancelImmediately",
          write({ status: "Cancelled" }),
        ),
        detail: record("detail", () => Promise.resolve({ historyLimit: 50 })),
        list: record("list", () =>
          Promise.resolve({ items: [], nextCursor: null }),
        ),
        retryPurchaseFulfillment: record(
          "retryPurchaseFulfillment",
          write({ purchaseId: "p", status: 1 }),
        ),
      },
      adminUsers: {
        verifyStepUp: record("verifyStepUp", () =>
          Promise.resolve({
            authorizationToken: "proof-token",
            expiresAtUtc: "2026-12-04T00:05:00Z",
          }),
        ),
      },
    }),
  };
});

import { GET as LIST } from "./route";
import { GET as DETAIL } from "./[subscriptionId]/route";
import { POST as ACTION } from "./[subscriptionId]/[action]/route";

const base = "https://admin.test/api/v1/admin/subscriptions";
const subscriptionId = "0b6f7f2c-8a8f-4b5e-9d1c-6c1e0f2a3b4c";
const tenantId = "7d0f1c2b-3a4e-4f5a-8b6c-9d0e1f2a3b4c";
const planId = "6a1f1b8e-6c1d-4f5e-9a1b-2c3d4e5f6a7b";

const act = (
  action: string,
  body: unknown,
  code: string | null = "123456",
  id = subscriptionId,
) =>
  ACTION(
    new Request(`${base}/${id}/${action}`, {
      body: JSON.stringify(body),
      headers: {
        "content-type": "application/json",
        ...(code ? { [ADMIN_STEP_UP_CODE_HEADER]: code } : {}),
      },
      method: "POST",
    }),
    { params: Promise.resolve({ action, subscriptionId: id }) },
  );

describe("admin subscriptions BFF", () => {
  beforeEach(() => {
    stub.calls = [];
    stub.write = null;
  });

  it("forwards only validated list filters", async () => {
    const response = await LIST(
      new Request(
        `${base}?Status=Active&PlanId=${planId}&BillingAccountOwnerType=Tenant&AutoRenew=false&CancelAtPeriodEnd=true&Cursor=abc%3D&Limit=20&Search=jane&accessToken=x`,
      ),
    );
    expect(response.status).toBe(200);
    expect(stub.calls).toEqual([
      {
        args: [
          {
            autoRenew: false,
            billingAccountOwnerType: "Tenant",
            cancelAtPeriodEnd: true,
            cursor: "abc=",
            limit: 20,
            planId,
            status: "Active",
          },
        ],
        name: "list",
      },
    ]);
  });

  it("rejects malformed filters before calling the API", async () => {
    for (const query of [
      "Status=PastDue",
      "PlanId=nope",
      "AutoRenew=yes",
      "Limit=0",
      "Limit=101",
      "CreatedFromUtc=2026-12-01",
      "Cursor=%3Cscript%3E",
    ]) {
      expect((await LIST(new Request(`${base}?${query}`))).status).toBe(400);
    }
    expect(stub.calls).toEqual([]);
  });

  it("reads a detail with a bounded history and 404s non-GUID ids", async () => {
    await DETAIL(new Request(`${base}/${subscriptionId}?HistoryLimit=25`), {
      params: Promise.resolve({ subscriptionId }),
    });
    expect(stub.calls[0]).toEqual({
      args: [{ subscriptionId }, { historyLimit: 25 }],
      name: "detail",
    });
    const missing = await DETAIL(new Request(`${base}/allocations`), {
      params: Promise.resolve({ subscriptionId: "allocations" }),
    });
    expect(missing.status).toBe(404);
    const tooMany = await DETAIL(
      new Request(`${base}/${subscriptionId}?HistoryLimit=500`),
      { params: Promise.resolve({ subscriptionId }) },
    );
    expect(tooMany.status).toBe(400);
  });

  it("binds a cancellation proof to its operation, path and exact body", async () => {
    const response = await act("immediate-cancellation", {
      reason: "  Fraud review ",
      status: "Cancelled",
      tenantId,
    });
    expect(response.status).toBe(200);
    const [verify, cancel] = stub.calls;
    expect(verify?.args[0]).toEqual({
      code: "123456",
      intendedRequest: {
        body: { reason: "Fraud review", tenantId },
        method: "POST",
        path: `/api/v1/admin/subscriptions/${subscriptionId}/immediate-cancellation`,
        query: null,
      },
      operation: "admin.subscriptions.cancel-immediately",
      verificationMethod: "authenticator",
    });
    expect(cancel).toEqual({
      args: [
        { subscriptionId },
        { reason: "Fraud review", tenantId },
        { headers: { "X-Step-Up-Authorization": "proof-token" } },
      ],
      name: "cancelImmediately",
    });
    expect(await response.text()).not.toContain("proof-token");
  });

  it("answers a fulfillment retry with 202 and allows no reason", async () => {
    const response = await act("purchase-fulfillment-retries", { tenantId });
    expect(response.status).toBe(202);
    expect(stub.calls[0]?.args[0]).toMatchObject({
      intendedRequest: { body: { tenantId } },
      operation: "admin.subscriptions.retry-purchase-fulfillment",
    });
  });

  it("rejects unknown actions, missing codes, tenants and reasons", async () => {
    expect((await act("reactivation", { reason: "x", tenantId })).status).toBe(
      404,
    );
    expect((await act("allocations", { tenantId }, "123456")).status).toBe(404);
    expect(
      (await act("immediate-cancellation", { reason: "x", tenantId }, null))
        .status,
    ).toBe(400);
    expect(
      (await act("cancellation-at-period-end", { reason: "x" })).status,
    ).toBe(400);
    expect(
      (await act("cancellation-at-period-end", { reason: " ", tenantId }))
        .status,
    ).toBe(400);
    expect(
      (
        await act("immediate-cancellation", {
          reason: "x".repeat(1001),
          tenantId,
        })
      ).status,
    ).toBe(400);
    expect(stub.calls).toEqual([]);
  });

  it("performs a rejected action once and passes the problem through", async () => {
    stub.write = () =>
      Promise.reject(
        new ApiError({
          kind: "conflict",
          safeMessage: "Subscription cannot be cancelled.",
          status: 409,
        }),
      );
    const response = await act("cancellation-at-period-end", {
      reason: "Customer request",
      tenantId,
    });
    expect(response.status).toBe(409);
    expect(stub.calls.map((call) => call.name)).toEqual([
      "verifyStepUp",
      "cancelAtPeriodEnd",
    ]);
  });
});

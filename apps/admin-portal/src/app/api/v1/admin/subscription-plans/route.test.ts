import { ADMIN_STEP_UP_CODE_HEADER, ApiError } from "@template/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const stub = vi.hoisted(() => ({
  calls: [] as Array<{ name: string; args: unknown[] }>,
  verify: null as null | (() => Promise<unknown>),
  write: null as null | (() => Promise<unknown>),
}));

vi.mock("@/lib/server-api", () => {
  const record =
    (name: string, result: () => Promise<unknown>) =>
    (...args: unknown[]) => {
      stub.calls.push({ args, name });
      return result();
    };
  const plan = { id: "p", isActive: true };
  return {
    createAppServerApiClient: async () => ({
      adminSubscriptionPlans: {
        create: record("create", () => stub.write?.() ?? Promise.resolve(plan)),
        list: record("list", () => Promise.resolve([plan])),
        setActivation: record(
          "setActivation",
          () => stub.write?.() ?? Promise.resolve(plan),
        ),
        update: record("update", () => stub.write?.() ?? Promise.resolve(plan)),
      },
      adminUsers: {
        verifyStepUp: record(
          "verifyStepUp",
          () =>
            stub.verify?.() ??
            Promise.resolve({
              authorizationToken: "proof-token",
              expiresAtUtc: "2026-12-04T00:05:00Z",
            }),
        ),
      },
    }),
  };
});

import { GET, POST } from "./route";
import { PUT as UPDATE } from "./[planId]/route";
import { PUT as ACTIVATION } from "./[planId]/activation/route";

const base = "https://admin.test/api/v1/admin/subscription-plans";
const planId = "6a1f1b8e-6c1d-4f5e-9a1b-2c3d4e5f6a7b";
const currencyId = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";

const send = (
  url: string,
  method: string,
  body: unknown,
  code: string | null = "123456",
) =>
  new Request(url, {
    body: JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      ...(code ? { [ADMIN_STEP_UP_CODE_HEADER]: code } : {}),
    },
    method,
  });

const createBody = {
  code: "PRO",
  currencyId,
  description: "For growing teams",
  features: ["Unlimited projects"],
  isActive: true,
  name: "Pro",
  // An actual amount: NGN 1,500.50 is forwarded as 1500.5, never rescaled.
  prices: [{ billingInterval: "Monthly", price: 1500.5 }],
  reason: "  Launch  ",
};

describe("admin subscription plans BFF", () => {
  beforeEach(() => {
    stub.calls = [];
    stub.verify = null;
    stub.write = null;
  });

  it("forwards only a valid IsActive filter", async () => {
    await GET(new Request(`${base}?IsActive=false&token=secret`));
    expect(stub.calls).toEqual([{ args: [{ isActive: false }], name: "list" }]);
    const bad = await GET(new Request(`${base}?IsActive=maybe`));
    expect(bad.status).toBe(400);
    expect(stub.calls).toHaveLength(1);
  });

  it("binds the step-up proof to the exact allowlisted body it sends", async () => {
    const response = await POST(
      send(base, "POST", { ...createBody, tenantId: "x", extra: true }),
    );
    expect(response.status).toBe(201);
    const [verify, create] = stub.calls;
    const sent = { ...createBody, reason: "Launch" };
    expect(verify).toEqual({
      args: [
        {
          code: "123456",
          intendedRequest: {
            body: sent,
            method: "POST",
            path: "/api/v1/admin/subscription-plans",
            query: null,
          },
          operation: "admin.subscription-plans.create",
          verificationMethod: "authenticator",
        },
      ],
      name: "verifyStepUp",
    });
    expect(create).toEqual({
      args: [sent, { headers: { "X-Step-Up-Authorization": "proof-token" } }],
      name: "create",
    });
    // The proof is never returned to the browser.
    expect(await response.text()).not.toContain("proof-token");
  });

  it("rejects a missing code or malformed body before verifying anything", async () => {
    const noCode = await POST(send(base, "POST", createBody, null));
    expect(noCode.status).toBe(400);
    expect(await noCode.json()).toMatchObject({
      code: "mfa_verification_required",
    });
    for (const prices of [
      [],
      [{ billingInterval: "Weekly", price: 1 }],
      [{ billingInterval: "Monthly", price: -1 }],
      [{ billingInterval: "Monthly", price: "100" }],
      [{ billingInterval: "Monthly", price: null }],
      // More decimal places than any ISO 4217 currency allows.
      [{ billingInterval: "Monthly", price: 1.23456 }],
      // Too many significant digits to have survived a double exactly.
      [{ billingInterval: "Monthly", price: 2 ** 60 }],
      [{ billingInterval: "Monthly", price: 1234567890123.456 }],
    ]) {
      const response = await POST(
        send(base, "POST", { ...createBody, prices }),
      );
      expect(response.status).toBe(400);
    }
    expect(stub.calls).toEqual([]);
  });

  it("forwards decimal and zero prices exactly as sent", async () => {
    const prices = [
      { billingInterval: "Monthly", price: 1500.5 },
      { billingInterval: "Yearly", price: 0 },
    ];
    const response = await POST(send(base, "POST", { ...createBody, prices }));
    expect(response.status).toBe(201);
    const create = stub.calls.find((call) => call.name === "create");
    expect((create?.args[0] as { prices: unknown }).prices).toEqual(prices);
    expect(
      JSON.stringify((create?.args[0] as { prices: unknown }).prices),
    ).toBe(
      '[{"billingInterval":"Monthly","price":1500.5},{"billingInterval":"Yearly","price":0}]',
    );
  });

  it("performs a failed mutation once and passes its problem through", async () => {
    stub.write = () =>
      Promise.reject(
        new ApiError({
          code: "mfa_proof_consumed",
          kind: "forbidden",
          safeMessage: "Verification expired.",
          status: 403,
        }),
      );
    const response = await UPDATE(
      send(`${base}/${planId}`, "PUT", {
        name: "Pro",
        prices: [{ billingInterval: "Yearly", price: 0 }],
      }),
      { params: Promise.resolve({ planId }) },
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "mfa_proof_consumed" });
    expect(stub.calls.map((call) => call.name)).toEqual([
      "verifyStepUp",
      "update",
    ]);
  });

  it("does not mutate when the code is rejected", async () => {
    stub.verify = () =>
      Promise.reject(
        new ApiError({
          code: "mfa_verification_failed",
          kind: "unauthorized",
          safeMessage: "Code rejected.",
          status: 401,
        }),
      );
    const response = await ACTIVATION(
      send(`${base}/${planId}/activation`, "PUT", { isActive: false }),
      { params: Promise.resolve({ planId }) },
    );
    expect(response.status).toBe(401);
    expect(stub.calls.map((call) => call.name)).toEqual(["verifyStepUp"]);
  });

  it("binds activation proofs to the plan's activation path", async () => {
    await ACTIVATION(
      send(`${base}/${planId}/activation`, "PUT", {
        isActive: false,
        reason: "Retired",
      }),
      { params: Promise.resolve({ planId }) },
    );
    expect(stub.calls[0]?.args[0]).toMatchObject({
      intendedRequest: {
        body: { isActive: false, reason: "Retired" },
        method: "PUT",
        path: `/api/v1/admin/subscription-plans/${planId}/activation`,
      },
      operation: "admin.subscription-plans.set-activation",
    });
    const notFound = await ACTIVATION(
      send(`${base}/nope/activation`, "PUT", { isActive: true }),
      { params: Promise.resolve({ planId: "nope" }) },
    );
    expect(notFound.status).toBe(404);
  });
});

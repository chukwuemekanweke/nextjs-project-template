import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import { ApiError } from "../client";
import { ADMIN_STEP_UP_CODE_HEADER } from "../index";

const base = "http://api.test";
const plans = `${base}/api/v1/admin/subscription-plans`;
const server = setupServer();
const client = () => createApiClient({ baseUrl: base });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const planId = "6a1f1b8e-6c1d-4f5e-9a1b-2c3d4e5f6a7b";
const plan = {
  code: "PRO",
  createdAtUtc: "2026-11-01T00:00:00Z",
  currencyCode: "NGN",
  currencyId: "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10",
  description: null,
  features: ["Unlimited projects"],
  id: planId,
  isActive: true,
  name: "Pro",
  prices: [
    { billingInterval: "Monthly", price: 2500.5 },
    { billingInterval: "Yearly", price: 25000 },
  ],
  updatedAtUtc: null,
};

describe("admin subscription plan operations", () => {
  it("lists plans with the backend IsActive filter", async () => {
    let url: URL | undefined;
    server.use(
      http.get(plans, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json([plan]);
      }),
    );
    await expect(
      client().adminSubscriptionPlans.list({ isActive: false }),
    ).resolves.toEqual([plan]);
    expect(url?.searchParams.get("IsActive")).toBe("false");

    await client().adminSubscriptionPlans.list();
    expect(url?.searchParams.has("IsActive")).toBe(false);
  });

  it("creates a plan with actual decimal prices and passes caller headers", async () => {
    let body: unknown;
    let header: string | null = null;
    server.use(
      http.post(plans, async ({ request }) => {
        body = await request.json();
        header = request.headers.get(ADMIN_STEP_UP_CODE_HEADER);
        return HttpResponse.json(plan, { status: 201 });
      }),
    );
    const request = {
      code: "PRO",
      currencyId: plan.currencyId,
      isActive: true,
      name: "Pro",
      prices: [{ billingInterval: "Monthly" as const, price: 1500.5 }],
      reason: "Launch",
    };
    await client().adminSubscriptionPlans.create(request, {
      headers: { [ADMIN_STEP_UP_CODE_HEADER]: "123456" },
    });
    expect(body).toEqual(request);
    expect(header).toBe("123456");
  });

  it("updates and toggles activation at the plan's path", async () => {
    const calls: Array<{ path: string; body: unknown }> = [];
    server.use(
      http.put(`${plans}/:planId`, async ({ request, params }) => {
        calls.push({ body: await request.json(), path: String(params.planId) });
        return HttpResponse.json(plan);
      }),
      http.put(`${plans}/:planId/activation`, async ({ request, params }) => {
        calls.push({
          body: await request.json(),
          path: `${String(params.planId)}/activation`,
        });
        return HttpResponse.json({ ...plan, isActive: false });
      }),
    );
    await client().adminSubscriptionPlans.update(
      { planId },
      { name: "Pro", prices: plan.prices as never },
    );
    await expect(
      client().adminSubscriptionPlans.setActivation(
        { planId },
        { isActive: false, reason: "Retired" },
      ),
    ).resolves.toMatchObject({ isActive: false });
    expect(calls).toEqual([
      { body: { name: "Pro", prices: plan.prices }, path: planId },
      {
        body: { isActive: false, reason: "Retired" },
        path: `${planId}/activation`,
      },
    ]);
  });

  it("normalizes a duplicate-code conflict", async () => {
    server.use(
      http.post(plans, () =>
        HttpResponse.json(
          { status: 409, title: "A subscription plan with this code exists." },
          { status: 409 },
        ),
      ),
    );
    const error = await client()
      .adminSubscriptionPlans.create({
        code: "PRO",
        currencyId: plan.currencyId,
        isActive: true,
        name: "Pro",
        prices: [{ billingInterval: "Monthly", price: 1 }],
      })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: "conflict", status: 409 });
  });
});

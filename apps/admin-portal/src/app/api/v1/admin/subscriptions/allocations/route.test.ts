import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * HTTP-boundary tests for the allocation and tenant-directory BFF routes
 * (CAF-FE-016). Only the backend is replaced: the routes run with the real
 * server API client and the real `withAdminStepUp`, and every outbound
 * backend request is recorded from the stubbed global `fetch`.
 */

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({ incomingHeaders: new Headers() }));

vi.mock("@/config/server-env", () => ({
  serverEnv: {
    ADMIN_REQUIRED_ROLE: "Administrator",
    API_BASE_URL: "http://backend.test",
    APP_ENVIRONMENT: "test",
    TENANT_ID: "1203d9d1-2a6b-48ef-9cc1-e561a23aff72",
  },
}));
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) =>
        name === "__Host-admin-session"
          ? { value: "admin-access-token" }
          : undefined,
    }),
  headers: () => Promise.resolve(state.incomingHeaders),
}));

import { GET as TENANTS } from "../../tenants/route";
import { POST as ALLOCATE } from "./route";

type Sent = Readonly<{
  body: unknown;
  headers: Record<string, string>;
  method: string;
  url: URL;
}>;

const STEP_UP_PATH = "/api/v1/authentication/security/step-up/verifications";
const ALLOCATIONS_PATH = "/api/v1/admin/subscriptions/allocations";
const tenantId = "7d0f1c2b-3a4e-4f5a-8b6c-9d0e1f2a3b4c";
const stakeholderId = "3c2b1a0f-9e8d-4c7b-a6f5-e4d3c2b1a0f9";
const planId = "6a1f1b8e-6c1d-4f5e-9a1b-2c3d4e5f6a7b";
const idempotencyKey = "5f0c8b9e-2a7d-4c1e-9b3f-8d6a4e2c1b0a";
const subscriptionId = "0d4c8e4a-27a1-4b8e-8f53-3f7d0b5f2c11";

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

let sent: Sent[] = [];
let respond: (request: Sent) => Response | Promise<Response>;
let proofs = 0;

const problem = (status: number, extra: Record<string, unknown> = {}) =>
  Response.json(
    { status, title: "Backend problem", ...extra },
    { headers: { "content-type": "application/problem+json" }, status },
  );

function backend(request: Sent, allocationStatus = 201): Response {
  if (request.url.pathname === STEP_UP_PATH) {
    proofs += 1;
    return Response.json({
      authorizationToken: `proof-${proofs}`,
      expiresAtUtc: "2099-01-01T00:02:00Z",
    });
  }
  if (request.url.pathname === ALLOCATIONS_PATH) {
    return Response.json(allocated, { status: allocationStatus });
  }
  return Response.json({ items: [], nextCursor: null });
}

beforeEach(() => {
  sent = [];
  proofs = 0;
  respond = (request) => backend(request);
  state.incomingHeaders = new Headers();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const text = await request.text();
      const record: Sent = {
        body: text ? (JSON.parse(text) as unknown) : undefined,
        headers: Object.fromEntries(request.headers),
        method: request.method,
        url: new URL(request.url),
      };
      sent.push(record);
      return respond(record);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const tenantBody = {
  allocationSource: "AdminAllocation",
  billingAccountOwnerType: "Tenant",
  billingInterval: "Monthly",
  idempotencyKey,
  planId,
  reason: "Partner launch",
  tenantId,
};

function allocate(body: unknown, code: string | null = "123456") {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (code !== null) headers[ADMIN_STEP_UP_CODE_HEADER] = code;
  state.incomingHeaders = new Headers(headers);
  return ALLOCATE(
    new Request(`https://admin.test${ALLOCATIONS_PATH}`, {
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers,
      method: "POST",
    }),
  );
}

describe("POST allocations BFF", () => {
  it("binds the proof to the exact allocation body and returns 201 for a new allocation", async () => {
    const response = await allocate({
      ...tenantBody,
      reason: "  Partner launch  ",
      unexpected: "dropped",
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(allocated);
    const [verify, mutation] = sent;
    expect(sent).toHaveLength(2);
    const expectedBody = {
      ...tenantBody,
      autoRenew: false,
      reason: "Partner launch",
    };
    expect(verify?.url.pathname).toBe(STEP_UP_PATH);
    expect(verify?.body).toEqual({
      code: "123456",
      intendedRequest: {
        body: expectedBody,
        method: "POST",
        path: ALLOCATIONS_PATH,
        query: null,
      },
      operation: "admin.subscriptions.allocate",
      verificationMethod: "authenticator",
    });
    expect(mutation?.method).toBe("POST");
    expect(mutation?.url.pathname).toBe(ALLOCATIONS_PATH);
    expect(mutation?.body).toEqual(expectedBody);
    expect(mutation?.body).not.toHaveProperty("stakeholderId");
    expect(mutation?.headers["x-step-up-authorization"]).toBe("proof-1");
    expect(mutation?.headers.authorization).toBe("Bearer admin-access-token");
    for (const request of sent) {
      expect(
        request.headers[ADMIN_STEP_UP_CODE_HEADER.toLowerCase()],
      ).toBeUndefined();
    }
  });

  it("forwards a stakeholder allocation with its dates unchanged", async () => {
    const body = {
      ...tenantBody,
      billingAccountOwnerType: "Stakeholder",
      endAtUtc: "2027-06-01T00:00:00.000Z",
      stakeholderId,
      startAtUtc: "2027-01-01T00:00:00.000Z",
    };
    const response = await allocate(body);
    expect(response.status).toBe(201);
    expect(sent[1]?.body).toEqual({ ...body, autoRenew: false });
    expect(
      (sent[0]?.body as { intendedRequest: { body: unknown } }).intendedRequest
        .body,
    ).toEqual(sent[1]?.body);
  });

  it("preserves 200 OK for an idempotent replay", async () => {
    respond = (request) => backend(request, 200);
    const response = await allocate(tenantBody);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(allocated);
  });

  it.each([
    ["no code", tenantBody, null],
    ["a malformed code", tenantBody, "12345"],
  ])("rejects %s before calling the backend", async (_label, body, code) => {
    const response = await allocate(body, code);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "mfa_verification_required",
    });
    expect(sent).toEqual([]);
  });

  it.each([
    ["malformed JSON", "{not json"],
    ["a non-GUID tenant", { ...tenantBody, tenantId: "acme" }],
    ["a non-GUID plan", { ...tenantBody, planId: "basic" }],
    [
      "an unknown owner type",
      { ...tenantBody, billingAccountOwnerType: "BillingAccount" },
    ],
    [
      "a stakeholder owner without a stakeholder",
      { ...tenantBody, billingAccountOwnerType: "Stakeholder" },
    ],
    ["a tenant owner with a stakeholder", { ...tenantBody, stakeholderId }],
    ["another allocation source", { ...tenantBody, allocationSource: "Trial" }],
    ["an unknown interval", { ...tenantBody, billingInterval: "Weekly" }],
    ["automatic renewal", { ...tenantBody, autoRenew: true }],
    ["a missing idempotency key", { ...tenantBody, idempotencyKey: undefined }],
    ["a malformed idempotency key", { ...tenantBody, idempotencyKey: "k1" }],
    ["a missing reason", { ...tenantBody, reason: undefined }],
    ["a blank reason", { ...tenantBody, reason: "   " }],
    ["an over-long reason", { ...tenantBody, reason: "x".repeat(1001) }],
    ["a non-timestamp start", { ...tenantBody, startAtUtc: "2027-01-01" }],
    [
      "an end before the start",
      {
        ...tenantBody,
        endAtUtc: "2027-01-01T00:00:00Z",
        startAtUtc: "2027-02-01T00:00:00Z",
      },
    ],
  ])("rejects %s without verifying or allocating", async (_label, body) => {
    const response = await allocate(body);
    expect(response.status).toBe(400);
    expect(sent).toEqual([]);
  });

  it("accepts a 1000-character reason", async () => {
    const response = await allocate({
      ...tenantBody,
      reason: "x".repeat(1000),
    });
    expect(response.status).toBe(201);
  });

  it.each([
    ["mfa_verification_failed", 401],
    ["mfa_enrollment_required", 403],
    ["mfa_verification_rate_limited", 429],
  ])("never allocates when verification fails (%s)", async (code, status) => {
    respond = () => problem(status, { code });
    const response = await allocate(tenantBody);
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ code });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url.pathname).toBe(STEP_UP_PATH);
  });

  it.each([
    [
      400,
      {
        errors: {
          EndAtUtc: ["EndAtUtc must be later than the entitlement start."],
        },
      },
    ],
    [403, {}],
    [404, {}],
    [409, {}],
    [422, {}],
  ])(
    "returns a rejected allocation (%i) once, with validation errors, and never replays the proof",
    async (status, extra) => {
      respond = (request) =>
        request.url.pathname === STEP_UP_PATH
          ? backend(request)
          : problem(status, extra);
      const response = await allocate(tenantBody);
      expect(response.status).toBe(status);
      const json = (await response.json()) as Record<string, unknown>;
      if ("errors" in extra) expect(json.errors).toEqual(extra.errors);
      expect(sent).toHaveLength(2);
      expect(proofs).toBe(1);
      expect(JSON.stringify(json)).not.toContain("proof-1");
    },
  );

  it("does not replay the allocation after a network failure", async () => {
    respond = (request) => {
      if (request.url.pathname === STEP_UP_PATH) return backend(request);
      throw new TypeError("fetch failed");
    };
    const response = await allocate(tenantBody);
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(sent).toHaveLength(2);
    expect(await response.text()).not.toContain("proof-1");
  });
});

describe("GET tenants BFF", () => {
  const tenants = (query = "") =>
    TENANTS(new Request(`https://admin.test/api/v1/admin/tenants${query}`));

  it("forwards only validated directory parameters", async () => {
    const page = { items: [{ id: tenantId, name: "Acme" }], nextCursor: "n" };
    respond = () => Response.json(page);
    const response = await tenants(
      "?Search=%20acme%20&Cursor=abc%3D&Limit=20&TenantId=x",
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(page);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url.pathname).toBe("/api/v1/admin/tenants");
    expect(Object.fromEntries(sent[0]?.url.searchParams ?? [])).toEqual({
      Cursor: "abc=",
      Limit: "20",
      Search: "acme",
    });
    expect(sent[0]?.headers.authorization).toBe("Bearer admin-access-token");
  });

  it("drops a blank search", async () => {
    await tenants("?Search=%20%20");
    expect(sent[0]?.url.search).toBe("");
  });

  it.each([
    ["an over-long search", `?Search=${"a".repeat(201)}`],
    ["a zero limit", "?Limit=0"],
    ["a large limit", "?Limit=101"],
    ["a non-numeric limit", "?Limit=ten"],
    ["a malformed cursor", "?Cursor=%3Cscript%3E"],
  ])("rejects %s without calling the backend", async (_label, query) => {
    const response = await tenants(query);
    expect(response.status).toBe(400);
    expect(sent).toEqual([]);
  });

  it.each([401, 403])(
    "passes through a %i authorization failure without sample tenants",
    async (status) => {
      respond = () => problem(status);
      const response = await tenants();
      expect(response.status).toBe(status);
      expect(await response.json()).not.toHaveProperty("items");
    },
  );
});

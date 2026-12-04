import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * HTTP-boundary tests for admin step-up (CAF-FE-019). Only the backend is
 * replaced: each route runs with the real server API client and the real
 * `withAdminStepUp`, and every outbound backend request (method, URL,
 * headers, body) is recorded from the stubbed global `fetch`.
 */

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  incomingHeaders: new Headers(),
}));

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

import { POST as userAction } from "./users/[userId]/[action]/route";
import {
  DELETE as removeRole,
  PUT as assignRole,
} from "./users/[userId]/roles/[roleName]/route";
import { DELETE as revokeSession } from "./users/[userId]/sessions/[sessionId]/route";
import { DELETE as revokeAllSessions } from "./users/[userId]/sessions/route";
import { POST as subscriptionAction } from "./subscriptions/[subscriptionId]/[action]/route";

type Sent = Readonly<{
  body: unknown;
  headers: Record<string, string>;
  method: string;
  path: string;
}>;

const STEP_UP_PATH = "/api/v1/authentication/security/step-up/verifications";
const userId = "6a1f1b8e-6c1d-4f5e-9a1b-2c3d4e5f6a7b";
const sessionId = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";
const subscriptionId = "0d4c8e4a-27a1-4b8e-8f53-3f7d0b5f2c11";

let sent: Sent[] = [];
let respond: (request: Sent, index: number) => Response | Promise<Response>;
let proofs = 0;

const problem = (status: number, code?: string) =>
  Response.json(
    { ...(code ? { code } : {}), status, title: "Backend problem" },
    {
      headers: { "content-type": "application/problem+json" },
      status,
    },
  );

/** Default backend: issues a new proof per verification, accepts writes. */
function backend(request: Sent): Response {
  if (request.path === STEP_UP_PATH) {
    proofs += 1;
    return Response.json({
      authorizationToken: `proof-${proofs}`,
      expiresAtUtc: "2099-01-01T00:02:00Z",
    });
  }
  return Response.json({ ok: true });
}

beforeEach(() => {
  sent = [];
  proofs = 0;
  respond = backend;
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
        path: new URL(request.url).pathname,
      };
      sent.push(record);
      return respond(record, sent.length - 1);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A browser request to the BFF (headers also become `next/headers`). */
function browser(
  method: string,
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  state.incomingHeaders = new Headers(headers);
  return new Request("https://admin.test/api/v1/admin/x", {
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json", ...headers },
    method,
  });
}

const lock = (body: unknown, headers?: Record<string, string>) =>
  userAction(browser("POST", body, headers), {
    params: Promise.resolve({ action: "lock", userId }),
  });

describe("admin step-up at the HTTP boundary", () => {
  it("verifies the exact intended request, then attaches the proof to that one mutation", async () => {
    const response = await lock({ code: "012345", reason: "  Fraud  " });

    expect(response.status).toBe(200);
    expect(sent.map((request) => `${request.method} ${request.path}`)).toEqual([
      `POST ${STEP_UP_PATH}`,
      `POST /api/v1/admin/users/${userId}/lock`,
    ]);
    const [verify, mutation] = sent;
    expect(verify?.body).toEqual({
      code: "012345",
      intendedRequest: {
        body: { reason: "Fraud" },
        method: "POST",
        path: `/api/v1/admin/users/${userId}/lock`,
        query: null,
      },
      operation: "admin.users.lock",
      verificationMethod: "authenticator",
    });
    expect(verify?.headers.authorization).toBe("Bearer admin-access-token");
    expect(verify?.headers["x-step-up-authorization"]).toBeUndefined();
    expect(mutation?.headers["x-step-up-authorization"]).toBe("proof-1");
    expect(mutation?.headers.authorization).toBe("Bearer admin-access-token");
    // The mutation body is exactly the body the proof was bound to.
    expect(mutation?.body).toEqual({ reason: "Fraud" });
    const text = await response.text();
    expect(text).not.toContain("proof-1");
    expect(text).not.toContain("012345");
  });

  it.each([
    ["a malformed code", { code: "12345", reason: "Fraud" }],
    ["a non-string code", { code: 123456, reason: "Fraud" }],
    ["a missing reason", { code: "123456" }],
    ["a blank reason", { code: "123456", reason: "   " }],
    ["an over-long reason", { code: "123456", reason: "x".repeat(501) }],
    ["malformed JSON", "{not json"],
    ["a non-object body", ["123456"]],
  ])("rejects %s before calling the backend", async (_label, body) => {
    const response = await lock(body);
    expect(response.status).toBe(400);
    expect(sent).toEqual([]);
  });

  it("rejects a non-GUID user id and an unknown action without calling the backend", async () => {
    const body = { code: "123456", reason: "Fraud" };
    const badId = await userAction(browser("POST", body), {
      params: Promise.resolve({ action: "lock", userId: "../roles" }),
    });
    const unknown = await userAction(browser("POST", body), {
      params: Promise.resolve({ action: "delete", userId }),
    });
    expect(badId.status).toBe(400);
    expect(unknown.status).toBe(404);
    expect(sent).toEqual([]);
  });

  it("ignores a browser-supplied proof and any client-chosen operation", async () => {
    await lock(
      {
        code: "123456",
        operation: "admin.users.unlock",
        reason: "Fraud",
      },
      { "X-Step-Up-Authorization": "forged-proof" },
    );

    for (const request of sent) {
      expect(request.headers["x-step-up-authorization"]).not.toBe(
        "forged-proof",
      );
    }
    expect((sent[0]?.body as { operation: string }).operation).toBe(
      "admin.users.lock",
    );
    expect(sent[1]?.headers["x-step-up-authorization"]).toBe("proof-1");
    expect(sent[1]?.body).toEqual({ reason: "Fraud" });
  });

  it("never performs the mutation when verification fails", async () => {
    respond = () => problem(401, "mfa_verification_failed");
    const response = await lock({ code: "000000", reason: "Fraud" });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      code: "mfa_verification_failed",
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.path).toBe(STEP_UP_PATH);
  });

  it.each([
    ["mfa_enrollment_required", 403],
    ["account_locked", 403],
    ["mfa_verification_rate_limited", 429],
  ])(
    "returns the verification failure %s without a mutation",
    async (code, status) => {
      respond = () => problem(status, code);
      const response = await lock({ code: "123456", reason: "Fraud" });
      expect(response.status).toBe(status);
      expect(await response.json()).toMatchObject({ code });
      expect(sent).toHaveLength(1);
    },
  );

  it.each([
    ["mfa_proof_consumed", 403],
    ["mfa_proof_expired", 403],
    ["mfa_operation_mismatch", 403],
    [undefined, 403],
    [undefined, 400],
    [undefined, 409],
  ])(
    "returns a rejected mutation (%s, %i) once and never replays the proof",
    async (code, status) => {
      respond = (request) =>
        request.path === STEP_UP_PATH
          ? backend(request)
          : problem(status, code);
      const response = await lock({ code: "123456", reason: "Fraud" });

      expect(response.status).toBe(status);
      if (code) expect(await response.json()).toMatchObject({ code });
      expect(sent).toHaveLength(2);
      expect(proofs).toBe(1);
    },
  );

  it("does not replay the mutation after a network failure", async () => {
    respond = (request) => {
      if (request.path === STEP_UP_PATH) return backend(request);
      throw new TypeError("fetch failed");
    };
    const response = await lock({ code: "123456", reason: "Fraud" });

    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(sent).toHaveLength(2);
    expect(await response.text()).not.toContain("proof-1");
  });

  it("does not attach a proof after an expired session (401) and does not retry", async () => {
    respond = () => problem(401);
    const response = await lock({ code: "123456", reason: "Fraud" });
    expect(response.status).toBe(401);
    expect(sent).toHaveLength(1);
  });

  it("gives concurrent requests their own proofs", async () => {
    const otherUser = "9c1f9f0e-1111-4c2d-8e3f-123456789abc";
    await Promise.all([
      lock({ code: "111111", reason: "First" }),
      userAction(browser("POST", { code: "222222", reason: "Second" }), {
        params: Promise.resolve({ action: "unlock", userId: otherUser }),
      }),
    ]);

    const mutations = sent.filter((request) => request.path !== STEP_UP_PATH);
    expect(mutations).toHaveLength(2);
    const proofsUsed = mutations.map(
      (request) => request.headers["x-step-up-authorization"],
    );
    expect(new Set(proofsUsed).size).toBe(2);
    for (const mutation of mutations) {
      const verification = sent.find(
        (request) =>
          request.path === STEP_UP_PATH &&
          (request.body as { intendedRequest: { path: string } })
            .intendedRequest.path === mutation.path,
      );
      expect(verification).toBeDefined();
    }
  });

  it("binds role and session operations to their own scopes", async () => {
    const body = { code: "123456", reason: "Access review" };
    await assignRole(browser("PUT", body), {
      params: Promise.resolve({ roleName: "FinanceOfficer", userId }),
    });
    await removeRole(browser("DELETE", body), {
      params: Promise.resolve({ roleName: "FinanceOfficer", userId }),
    });
    await revokeSession(browser("DELETE", body), {
      params: Promise.resolve({ sessionId, userId }),
    });
    await revokeAllSessions(browser("DELETE", body), {
      params: Promise.resolve({ userId }),
    });

    const verifications = sent
      .filter((request) => request.path === STEP_UP_PATH)
      .map((request) => {
        const verify = request.body as {
          intendedRequest: { method: string; path: string };
          operation: string;
        };
        return [
          verify.operation,
          verify.intendedRequest.method,
          verify.intendedRequest.path,
        ];
      });
    expect(verifications).toEqual([
      [
        "admin.users.roles.assign",
        "PUT",
        `/api/v1/admin/users/${userId}/roles/FinanceOfficer`,
      ],
      [
        "admin.users.roles.remove",
        "DELETE",
        `/api/v1/admin/users/${userId}/roles/FinanceOfficer`,
      ],
      [
        "admin.users.sessions.revoke",
        "DELETE",
        `/api/v1/admin/users/${userId}/sessions/${sessionId}`,
      ],
      [
        "admin.users.sessions.revoke-all",
        "DELETE",
        `/api/v1/admin/users/${userId}/sessions`,
      ],
    ]);
    const mutations = sent.filter((request) => request.path !== STEP_UP_PATH);
    expect(mutations.map((request) => request.method)).toEqual([
      "PUT",
      "DELETE",
      "DELETE",
      "DELETE",
    ]);
    expect(
      mutations.map((request) => request.headers["x-step-up-authorization"]),
    ).toEqual(["proof-1", "proof-2", "proof-3", "proof-4"]);
  });

  it("preserves 202 Accepted for a purchase-fulfillment retry and keeps the code header upstream-free", async () => {
    respond = (request) =>
      request.path === STEP_UP_PATH
        ? backend(request)
        : Response.json(
            { purchaseId: "p", status: "FulfillmentPending" },
            { status: 202 },
          );
    const response = await subscriptionAction(
      browser(
        "POST",
        { tenantId: "1203d9d1-2a6b-48ef-9cc1-e561a23aff72" },
        { [ADMIN_STEP_UP_CODE_HEADER]: "123456" },
      ),
      {
        params: Promise.resolve({
          action: "purchase-fulfillment-retries",
          subscriptionId,
        }),
      },
    );

    expect(response.status).toBe(202);
    expect(sent).toHaveLength(2);
    expect(sent[1]?.path).toBe(
      `/api/v1/admin/subscriptions/${subscriptionId}/purchase-fulfillment-retries`,
    );
    expect(sent[1]?.headers["x-step-up-authorization"]).toBe("proof-1");
    for (const request of sent) {
      expect(
        request.headers[ADMIN_STEP_UP_CODE_HEADER.toLowerCase()],
      ).toBeUndefined();
    }
  });
});

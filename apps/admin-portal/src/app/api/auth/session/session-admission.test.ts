import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Admin session establishment at the HTTP boundary: the real routes, server
 * API client and admission policy run; only the backend `fetch` is stubbed.
 * Sign-in and refresh admit any seeded administrative role and never store a
 * session that is not admitted.
 */

const cookieJar = vi.hoisted(() => new Map<string, string>());

vi.mock("server-only", () => ({}));
vi.mock("@/config/server-env", () => ({
  serverEnv: {
    API_BASE_URL: "http://backend.test",
    APP_ENVIRONMENT: "test",
    TENANT_ID: "1203d9d1-2a6b-48ef-9cc1-e561a23aff72",
  },
}));
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) =>
        cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined,
    }),
  headers: () => Promise.resolve(new Headers()),
}));

import { POST as refresh } from "./refresh/route";
import { DELETE as logout, POST as signIn } from "./route";

const ACCESS = "__Host-admin-session";
const REFRESH = "__Host-admin-refresh-session";

function token(payload: Record<string, unknown>): string {
  return `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;
}

function session(accessToken: string, extra: Record<string, unknown> = {}) {
  return {
    accessToken,
    expiresAtUtc: "2099-09-25T11:00:00Z",
    refreshToken: "refresh-secret",
    refreshTokenExpiresAtUtc: "2099-10-25T11:00:00Z",
    tokenType: "Bearer",
    ...extra,
  };
}

type Sent = Readonly<{ authorization: string | null; path: string }>;
let sent: Sent[] = [];
let respond: (path: string) => Response;

beforeEach(() => {
  sent = [];
  cookieJar.clear();
  respond = () => new Response(null, { status: 204 });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const path = new URL(request.url).pathname;
      sent.push({ authorization: request.headers.get("authorization"), path });
      return respond(path);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const credentials = () =>
  new Request("https://admin.test/api/auth/session", {
    body: JSON.stringify({ email: "a@example.com", password: "secret" }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
const setCookies = (response: Response) =>
  response.headers.getSetCookie().join("\n");

describe("admin sign-in admission", () => {
  it.each([
    "Administrator",
    "ComplianceOfficer",
    "FinanceOfficer",
    "SupportAgent",
  ])("establishes a session for a %s", async (role) => {
    const accessToken = token({ role });
    respond = (path) =>
      path === "/api/v1/authentication/sessions"
        ? Response.json(session(accessToken, { outcome: "authenticated" }))
        : new Response(null, { status: 204 });
    const response = await signIn(credentials());

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      expiresAtUtc: "2099-09-25T11:00:00Z",
      status: "authenticated",
      tokenType: "Bearer",
    });
    expect(JSON.stringify(body)).not.toContain(accessToken);
    expect(setCookies(response)).toContain(`${ACCESS}=${accessToken}`);
    expect(setCookies(response)).toContain(`${REFRESH}=refresh-secret`);
    expect(setCookies(response)).toMatch(/HttpOnly/i);
    expect(sent.map((request) => request.path)).toEqual([
      "/api/v1/authentication/sessions",
    ]);
  });

  it("refuses a customer-only account, ends the issued session and stores nothing", async () => {
    const accessToken = token({ role: "Customer" });
    respond = (path) =>
      path === "/api/v1/authentication/sessions"
        ? Response.json(session(accessToken, { outcome: "authenticated" }))
        : new Response(null, { status: 204 });
    const response = await signIn(credentials());

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "forbidden" });
    expect(setCookies(response)).toContain(`${ACCESS}=;`);
    expect(setCookies(response)).not.toContain(accessToken);
    expect(setCookies(response)).not.toContain("refresh-secret");
    expect(sent).toEqual([
      { authorization: null, path: "/api/v1/authentication/sessions" },
      {
        authorization: `Bearer ${accessToken}`,
        path: "/api/v1/authentication/sessions/logout",
      },
    ]);
  });

  it("passes backend credential failures through unchanged (not an admission decision)", async () => {
    respond = () =>
      Response.json(
        { code: "invalid_credentials", status: 401, title: "Invalid" },
        { status: 401 },
      );
    const response = await signIn(credentials());
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      code: "invalid_credentials",
    });
    expect(setCookies(response)).not.toContain(`${ACCESS}=header`);
  });
});

describe("admin refresh admission", () => {
  it("rotates an administrative session", async () => {
    cookieJar.set(REFRESH, "refresh-old");
    const rotated = token({ role: ["SupportAgent", "Customer"] });
    respond = () => Response.json(session(rotated));
    const response = await refresh();

    expect(response.status).toBe(200);
    expect(setCookies(response)).toContain(`${ACCESS}=${rotated}`);
  });

  it("rejects a refreshed session whose administrative roles were removed", async () => {
    cookieJar.set(REFRESH, "refresh-old");
    const demoted = token({ role: "Customer" });
    respond = (path) =>
      path.endsWith("/refresh")
        ? Response.json(session(demoted))
        : new Response(null, { status: 204 });
    const response = await refresh();

    expect(response.status).toBe(403);
    expect(setCookies(response)).toContain(`${ACCESS}=;`);
    expect(setCookies(response)).toContain(`${REFRESH}=;`);
    expect(setCookies(response)).not.toContain(demoted);
    expect(sent.at(-1)).toEqual({
      authorization: `Bearer ${demoted}`,
      path: "/api/v1/authentication/sessions/logout",
    });
  });

  it("clears the session when the backend refuses the refresh", async () => {
    cookieJar.set(REFRESH, "revoked");
    respond = () =>
      Response.json(
        { code: "invalid_refresh_token", status: 401 },
        { status: 401 },
      );
    const response = await refresh();
    expect(response.status).toBe(401);
    expect(setCookies(response)).toContain(`${ACCESS}=;`);
  });

  it("answers 401 without calling the backend when there is no refresh cookie", async () => {
    const response = await refresh();
    expect(response.status).toBe(401);
    expect(sent).toEqual([]);
  });
});

describe("admin logout", () => {
  it("clears both session cookies and the challenge cookie even when the backend is unavailable", async () => {
    cookieJar.set(ACCESS, token({ role: "Administrator" }));
    respond = () => new Response(null, { status: 503 });
    const response = await logout();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      backendRevocation: "unconfirmed",
      localCleanup: "confirmed",
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(setCookies(response)).toContain(`${ACCESS}=;`);
    expect(setCookies(response)).toContain(`${REFRESH}=;`);
    expect(setCookies(response)).toContain(
      "__Host-admin-two-factor-challenge=;",
    );
  });
});

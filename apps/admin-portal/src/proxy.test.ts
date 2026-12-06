import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Admin proxy admission at the HTTP boundary: the real proxy and server API
 * client run; only the backend `fetch` is stubbed. Admission is "any seeded
 * administrative role" on the existing access token and on every refreshed
 * one. Page-level authorization stays with the backend.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/config/server-env", () => ({
  serverEnv: {
    API_BASE_URL: "http://backend.test",
    APP_ENVIRONMENT: "test",
    TENANT_ID: "1203d9d1-2a6b-48ef-9cc1-e561a23aff72",
  },
}));

import { proxy } from "./proxy";

const ACCESS = "__Host-admin-session";
const REFRESH = "__Host-admin-refresh-session";
const future = () => Math.floor(Date.now() / 1_000) + 600;
const past = () => Math.floor(Date.now() / 1_000) - 60;

function token(payload: Record<string, unknown>): string {
  return `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;
}

type Sent = Readonly<{ authorization: string | null; path: string }>;
let sent: Sent[] = [];
let respond: (path: string) => Response;

beforeEach(() => {
  sent = [];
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

function navigate(
  path: string,
  cookies: Partial<Record<typeof ACCESS | typeof REFRESH, string>>,
) {
  const request = new NextRequest(`https://admin.test${path}`);
  for (const [name, value] of Object.entries(cookies)) {
    request.cookies.set(name, value);
  }
  return proxy(request);
}

function refreshedSession(accessToken: string, refreshToken = "rotated") {
  return Response.json({
    accessToken,
    expiresAtUtc: new Date(future() * 1_000).toISOString(),
    refreshToken,
    refreshTokenExpiresAtUtc: "2099-10-25T11:00:00Z",
    tokenType: "Bearer",
  });
}

const isPassThrough = (response: Response) =>
  response.headers.get("x-middleware-next") === "1";
const setCookies = (response: Response) =>
  response.headers.getSetCookie().join("\n");

function expectSignInRedirect(response: Response, returnTo: string) {
  expect(response.status).toBe(307);
  const location = new URL(response.headers.get("location")!);
  expect(location.pathname).toBe("/sign-in");
  expect(location.searchParams.get("returnTo")).toBe(returnTo);
  expect(setCookies(response)).toContain(`${ACCESS}=;`);
  expect(setCookies(response)).toContain(`${REFRESH}=;`);
}

describe("admin proxy admission", () => {
  it.each([
    "Administrator",
    "ComplianceOfficer",
    "FinanceOfficer",
    "SupportAgent",
  ])(
    "admits an active %s access token without calling the backend",
    async (role) => {
      const response = await navigate("/users", {
        [ACCESS]: token({ exp: future(), role }),
      });
      expect(isPassThrough(response)).toBe(true);
      expect(sent).toEqual([]);
    },
  );

  it("lets an admitted role navigate directly to a page its permissions may not cover; the backend answers with 403", async () => {
    // A SupportAgent has no `audit.read`. The proxy decides admission only;
    // the audit read itself is denied by the backend inside the page.
    const response = await navigate("/audit", {
      [ACCESS]: token({ exp: future(), role: "SupportAgent" }),
    });
    expect(isPassThrough(response)).toBe(true);
  });

  it("sends a customer-only session without a refresh token to sign-in", async () => {
    const response = await navigate("/payments?page=2", {
      [ACCESS]: token({ exp: future(), role: "Customer" }),
    });
    expectSignInRedirect(response, "/payments?page=2");
    expect(sent).toEqual([]);
  });

  it.each([
    ["no role claim", token({ exp: future() })],
    ["a malformed role claim", token({ exp: future(), role: 1 })],
    [
      "mixed valid and malformed claims",
      token({ exp: future(), role: ["Administrator", 1] }),
    ],
    ["an undecodable token", "not-a-jwt"],
  ])("rejects an access token with %s", async (_, accessToken) => {
    const response = await navigate("/", { [ACCESS]: accessToken });
    expectSignInRedirect(response, "/");
  });

  it("refreshes an expired administrator token and stores the rotated session", async () => {
    const rotated = token({ exp: future(), role: "FinanceOfficer" });
    respond = () => refreshedSession(rotated);
    const response = await navigate("/analytics/payments", {
      [ACCESS]: token({ exp: past(), role: "FinanceOfficer" }),
      [REFRESH]: "refresh-secret",
    });

    expect(isPassThrough(response)).toBe(true);
    expect(sent.map((request) => request.path)).toEqual([
      "/api/v1/authentication/sessions/refresh",
    ]);
    expect(setCookies(response)).toContain(`${ACCESS}=${rotated}`);
    expect(setCookies(response)).toContain(`${REFRESH}=rotated`);
  });

  it("refreshes a missing access token from the refresh cookie", async () => {
    respond = () =>
      refreshedSession(token({ exp: future(), role: "ComplianceOfficer" }));
    const response = await navigate("/kyc", { [REFRESH]: "refresh-secret" });
    expect(isPassThrough(response)).toBe(true);
  });

  it("rejects a refreshed token whose administrative roles were removed, and ends that session", async () => {
    const demoted = token({ exp: future(), role: "Customer" });
    respond = (path) =>
      path.endsWith("/refresh")
        ? refreshedSession(demoted)
        : new Response(null, { status: 204 });
    const response = await navigate("/users", {
      [ACCESS]: token({ exp: past(), role: "Administrator" }),
      [REFRESH]: "refresh-secret",
    });

    expectSignInRedirect(response, "/users");
    expect(setCookies(response)).not.toContain(demoted);
    expect(sent).toEqual([
      { authorization: null, path: "/api/v1/authentication/sessions/refresh" },
      {
        authorization: `Bearer ${demoted}`,
        path: "/api/v1/authentication/sessions/logout",
      },
    ]);
  });

  it("admits a refreshed token whose role changed to another administrative role", async () => {
    respond = () =>
      refreshedSession(token({ exp: future(), role: "SupportAgent" }));
    const response = await navigate("/users", {
      [ACCESS]: token({ exp: past(), role: "Administrator" }),
      [REFRESH]: "refresh-secret",
    });
    expect(isPassThrough(response)).toBe(true);
  });

  it("sends the administrator to sign-in when the refresh is refused", async () => {
    respond = () =>
      Response.json(
        { code: "invalid_refresh_token", status: 401 },
        { status: 401 },
      );
    const response = await navigate("/plans", {
      [ACCESS]: token({ exp: past(), role: "Administrator" }),
      [REFRESH]: "revoked",
    });
    expectSignInRedirect(response, "/plans");
  });

  it("never runs admission on the sign-in page itself", async () => {
    const response = await navigate("/sign-in", {});
    expect(isPassThrough(response)).toBe(true);
    expect(sent).toEqual([]);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Current-permissions BFF at the HTTP boundary: the real server API client
 * runs, only the backend `fetch` is stubbed.
 */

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
        name === "__Host-admin-session"
          ? { value: "admin-access-token" }
          : undefined,
    }),
  headers: () => Promise.resolve(new Headers()),
}));

import { GET } from "./route";

let sent: Request[] = [];
let respond: () => Response;

beforeEach(() => {
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push(new Request(input, init));
      return respond();
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const problem = (status: number, code: string) =>
  Response.json(
    { code, correlationId: "req-1", status, title: "Problem" },
    {
      headers: { "content-type": "application/problem+json" },
      status,
    },
  );

describe("current permissions BFF", () => {
  it("returns the caller's own effective permissions with their session, never cached", async () => {
    const body = {
      isAdminPortalEligible: true,
      permissions: ["subscriptions.read", "users.read"],
      roles: ["SupportAgent"],
    };
    respond = () => Response.json(body);
    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(body);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(sent).toHaveLength(1);
    expect(new URL(sent[0]!.url).pathname).toBe(
      "/api/v1/authentication/me/permissions",
    );
    expect(sent[0]!.method).toBe("GET");
    expect(sent[0]!.headers.get("authorization")).toBe(
      "Bearer admin-access-token",
    );
  });

  it("passes a customer's empty answer through as data", async () => {
    respond = () =>
      Response.json({
        isAdminPortalEligible: false,
        permissions: [],
        roles: [],
      });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      isAdminPortalEligible: false,
    });
  });

  it.each([
    [401, "authentication_required"],
    [401, "invalid_access_token"],
    [403, "session_inactive"],
    [500, "internal_error"],
  ])(
    "passes a %i %s problem through, never as an empty grant",
    async (status, code) => {
      respond = () => problem(status, code);
      const response = await GET();

      expect(response.status).toBe(status);
      const body = await response.json();
      expect(body).toMatchObject({ code });
      expect(body).not.toHaveProperty("permissions");
      expect(response.headers.get("cache-control")).toBe("no-store, private");
    },
  );
});

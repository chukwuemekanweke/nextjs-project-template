import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Admin authenticator enrollment BFF (CAF-FE-019) at the HTTP boundary:
 * the real server API client runs, only the backend `fetch` is stubbed.
 */

vi.mock("server-only", () => ({}));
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
  headers: () => Promise.resolve(new Headers()),
}));

import { GET as status } from "./route";
import { POST as setup } from "./setup/route";
import { POST as verify } from "./verify/route";

type Sent = Readonly<{
  body: unknown;
  headers: Record<string, string>;
  method: string;
  path: string;
}>;

const BASE = "/api/v1/authentication/security/two-factor";
let sent: Sent[] = [];
let respond: (request: Sent) => Response;

beforeEach(() => {
  sent = [];
  respond = () => Response.json({});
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
      return respond(record);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const post = (body: unknown) =>
  new Request(`https://admin.test${BASE}/verify`, {
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });

describe("admin two-factor enrollment BFF", () => {
  it("reads the administrator's own status with their session, never cached", async () => {
    respond = () =>
      Response.json({ enabled: false, recoveryCodesRemaining: 0 });
    const response = await status();

    expect(await response.json()).toEqual({
      enabled: false,
      recoveryCodesRemaining: 0,
    });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(sent).toEqual([
      expect.objectContaining({ method: "GET", path: BASE }),
    ]);
    expect(sent[0]?.headers.authorization).toBe("Bearer admin-access-token");
  });

  it("starts setup and returns the one-time key without caching it", async () => {
    respond = () =>
      Response.json({
        authenticatorUri: "otpauth://totp/Template:admin?secret=KEY",
        sharedKey: "ABCD EFGH",
      });
    const response = await setup();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(sent.map((r) => `${r.method} ${r.path}`)).toEqual([
      `POST ${BASE}/setup`,
    ]);
  });

  it("forwards only a six-digit code and returns the recovery codes once", async () => {
    respond = () => Response.json({ recoveryCodes: ["AAAA1BBBB2"] });
    const response = await verify(
      post({ code: "012345", extra: "dropped", verificationMethod: "x" }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ recoveryCodes: ["AAAA1BBBB2"] });
    expect(sent).toEqual([
      expect.objectContaining({
        body: { code: "012345" },
        method: "POST",
        path: `${BASE}/verify`,
      }),
    ]);
  });

  it.each([
    ["a short code", { code: "12345" }],
    ["a non-numeric code", { code: "12a456" }],
    ["a numeric code value", { code: 123456 }],
    ["malformed JSON", "{"],
  ])("rejects %s without calling the backend", async (_label, body) => {
    const response = await verify(post(body));
    expect(response.status).toBe(400);
    expect(sent).toEqual([]);
  });

  it.each([
    [401, "invalid_two_factor_code"],
    [409, undefined],
  ])(
    "preserves a rejected enrollment status (%i)",
    async (statusCode, code) => {
      respond = () =>
        Response.json(
          {
            ...(code ? { code } : {}),
            detail: "internal detail",
            status: statusCode,
            title: "Rejected",
          },
          {
            headers: { "content-type": "application/problem+json" },
            status: statusCode,
          },
        );
      const response = await verify(post({ code: "123456" }));
      expect(response.status).toBe(statusCode);
      expect(sent).toHaveLength(1);
    },
  );
});

import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import { PUT } from "./route";

type Sent = Readonly<{
  body: unknown;
  headers: Headers;
  method: string;
  url: URL;
}>;

const providerId = "019abc00-0000-7000-8000-000000000099";
const path = `/api/v1/payment-providers/${providerId}/activation`;
let sent: Sent[] = [];

beforeEach(() => {
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const text = await request.text();
      sent.push({
        body: text ? (JSON.parse(text) as unknown) : undefined,
        headers: request.headers,
        method: request.method,
        url: new URL(request.url),
      });
      if (
        request.url.endsWith("/authentication/security/step-up/verifications")
      ) {
        return Response.json({
          authorizationToken: "single-use-proof",
          expiresAtUtc: "2099-01-01T00:02:00Z",
        });
      }
      return new Response(null, { status: 204 });
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

function activate(body: unknown, code = "123456", id = providerId) {
  return PUT(
    new Request(
      `https://admin.test/api/v1/payment-providers/${id}/activation`,
      {
        body: JSON.stringify(body),
        headers: {
          "content-type": "application/json",
          [ADMIN_STEP_UP_CODE_HEADER]: code,
        },
        method: "PUT",
      },
    ),
    { params: Promise.resolve({ providerId: id }) },
  );
}

describe("PUT payment-provider activation BFF", () => {
  it("binds one proof to the normalized activation request", async () => {
    const response = await activate({
      isActive: false,
      reason: "  Planned maintenance  ",
      unexpected: "dropped",
    });

    expect(response.status).toBe(204);
    expect(sent).toHaveLength(2);
    expect(sent[0]?.body).toEqual({
      code: "123456",
      intendedRequest: {
        body: { isActive: false, reason: "Planned maintenance" },
        method: "PUT",
        path,
        query: null,
      },
      operation: "admin.payment-providers.set-activation",
      verificationMethod: "authenticator",
    });
    expect(sent[1]?.url.pathname).toBe(path);
    expect(sent[1]?.method).toBe("PUT");
    expect(sent[1]?.body).toEqual({
      isActive: false,
      reason: "Planned maintenance",
    });
    expect(sent[1]?.headers.get("authorization")).toBe(
      "Bearer admin-access-token",
    );
    expect(sent[1]?.headers.get("x-step-up-authorization")).toBe(
      "single-use-proof",
    );
    expect(sent[1]?.headers.get(ADMIN_STEP_UP_CODE_HEADER)).toBeNull();
  });

  it.each([
    ["invalid provider id", { isActive: true }, "123456", "provider", 404],
    ["missing code", { isActive: true }, "", providerId, 400],
    ["invalid body", { isActive: "yes" }, "123456", providerId, 400],
  ])(
    "rejects %s before calling the backend",
    async (_label, body, code, id, expectedStatus) => {
      const response = await activate(body, code, id);
      expect(response.status).toBe(expectedStatus);
      expect(sent).toEqual([]);
    },
  );
});

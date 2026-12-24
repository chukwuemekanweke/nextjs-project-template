import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ accessToken: "admin-access-token" }));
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
      get: () => ({ value: state.accessToken }),
    }),
  headers: () => Promise.resolve(new Headers()),
}));

import { POST } from "./route";

const url = "https://admin.test/api/v1/admin/audit-logs/export";
const key = "019abc00-0000-7000-8000-000000000099";
let sent: Request[] = [];

beforeEach(() => {
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push(new Request(input, init));
      return Response.json(
        { exportId: key, status: "Pending" },
        { status: 202 },
      );
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("POST /api/v1/admin/audit-logs/export (BFF)", () => {
  it("forwards exact filters, idempotency and the server-held bearer token", async () => {
    const response = await POST(
      new Request(url, {
        body: JSON.stringify({
          action: "users.locked",
          cursor: "must-not-forward",
          limit: 100,
          toUtc: "2026-12-01T00:00:00Z",
        }),
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        method: "POST",
      }),
    );
    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe(
      "http://backend.test/api/v1/admin/audit-logs/export",
    );
    expect(sent[0]!.headers.get("authorization")).toBe(
      "Bearer admin-access-token",
    );
    expect(sent[0]!.headers.get("Idempotency-Key")).toBe(key);
    expect(await sent[0]!.json()).toEqual({
      action: "users.locked",
      toUtc: "2026-12-01T00:00:00Z",
    });
  });

  it.each([
    [{ action: "unknown" }, key],
    [{ action: "users.locked" }, "not-a-guid"],
  ])(
    "rejects invalid input before calling the backend",
    async (body, idempotencyKey) => {
      const response = await POST(
        new Request(url, {
          body: JSON.stringify(body),
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          method: "POST",
        }),
      );
      expect(response.status).toBe(400);
      expect(sent).toHaveLength(0);
    },
  );
});

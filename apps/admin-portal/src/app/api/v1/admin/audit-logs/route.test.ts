import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * HTTP-boundary tests for the audit journal BFF (CAF-FE-022). Only the
 * backend is replaced: the route runs with the real server API client and
 * every outbound request is recorded from the stubbed global `fetch`.
 */

vi.mock("server-only", () => ({}));

const state = vi.hoisted(() => ({
  accessToken: "admin-access-token" as string | undefined,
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
        name === "__Host-admin-session" && state.accessToken
          ? { value: state.accessToken }
          : undefined,
    }),
  headers: () => Promise.resolve(new Headers()),
}));

import { GET } from "./route";

const bff = "https://admin.test/api/v1/admin/audit-logs";
const guid = "019abc00-0000-7000-8000-000000000004";
const page = {
  items: [
    {
      action: "users.locked",
      actor: {
        displayName: "Example Administrator",
        stakeholderId: null,
        userId: "019abc00-0000-7000-8000-000000000002",
      },
      actorTenantId: null,
      changes: { isAdministrativelyLocked: { current: true, previous: false } },
      correlationId: "example-correlation-id",
      flowId: null,
      id: "019abc00-0000-7000-8000-000000000001",
      occurredAtUtc: "2026-11-24T16:02:00+00:00",
      reason: "Suspected account takeover",
      target: { displayName: "Example User", id: guid, type: "User" },
      targetTenantId: null,
    },
  ],
  page: 1,
  pageSize: 20,
  totalCount: 1,
};

let sent: Request[] = [];
let respond: () => Response = () => Response.json(page);

const problem = (status: number, extra: Record<string, unknown> = {}) =>
  Response.json(
    {
      correlationId: "backend-c-1",
      status,
      title: "Backend problem",
      ...extra,
    },
    { headers: { "content-type": "application/problem+json" }, status },
  );

beforeEach(() => {
  sent = [];
  state.accessToken = "admin-access-token";
  respond = () => Response.json(page);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push(new Request(input, init));
      return respond();
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("GET /api/v1/admin/audit-logs (BFF)", () => {
  it("forwards only allowlisted filters with the server-held bearer token", async () => {
    const response = await GET(
      new Request(
        `${bff}?Search=%20lock%20&Action=users.locked&ActorUserId=${guid}&TargetType=User&TargetId=${guid}&TenantId=${guid}&CorrelationId=c%2F1&FromUtc=2026-11-01T00%3A00%3A00.000Z&ToUtc=2026-12-01T00%3A00%3A00.000Z&Page=2&PageSize=20&accessToken=stolen&Url=http%3A%2F%2Fevil.test&Format=csv`,
      ),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(page);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(sent).toHaveLength(1);
    const [request] = sent;
    const url = new URL(request!.url);
    expect(`${url.origin}${url.pathname}`).toBe(
      "http://backend.test/api/v1/admin/audit-logs",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      Action: "users.locked",
      ActorUserId: guid,
      CorrelationId: "c/1",
      FromUtc: "2026-11-01T00:00:00.000Z",
      Page: "2",
      PageSize: "20",
      Search: "lock",
      TargetId: guid,
      TargetType: "User",
      TenantId: guid,
      ToUtc: "2026-12-01T00:00:00.000Z",
    });
    expect(request!.method).toBe("GET");
    expect(request!.headers.get("authorization")).toBe(
      "Bearer admin-access-token",
    );
    // The configured tenant header is sent; the TenantId filter is not
    // promoted to tenant context.
    expect(request!.headers.get("x-tenant-id")).toBe(
      "1203d9d1-2a6b-48ef-9cc1-e561a23aff72",
    );
  });

  it("never returns the bearer token to the browser", async () => {
    const response = await GET(new Request(bff));
    const text = await response.text();
    expect(text).not.toContain("admin-access-token");
    expect([...response.headers.values()].join(" ")).not.toContain(
      "admin-access-token",
    );
  });

  it("sends no credentials without a session and passes the backend's 401 through", async () => {
    state.accessToken = undefined;
    respond = () => problem(401, { code: "unauthorized" });

    const response = await GET(new Request(bff));

    expect(sent[0]!.headers.has("authorization")).toBe(false);
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
  });

  it.each([
    [403, "forbidden"],
    [400, "validation_failed"],
    [503, "service_unavailable"],
  ])("preserves the backend's %s problem", async (status, code) => {
    respond = () =>
      problem(status, {
        code,
        ...(status === 400
          ? { errors: { Action: ["Action must be a known action."] } }
          : {}),
      });

    const response = await GET(new Request(bff));

    expect(response.status).toBe(status);
    expect(response.headers.get("content-type")).toContain(
      "application/problem+json",
    );
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    const body = (await response.json()) as Record<string, unknown>;
    if (status !== 503) expect(body.code).toBe(code);
  });

  it.each([
    "Search=a",
    "Action=users.deleted",
    "TargetType=Tenant",
    "ActorUserId=not-a-guid",
    "TenantId=00000000-0000-0000-0000-000000000000",
    "FromUtc=2026-11-02",
    "FromUtc=2026-11-02T00%3A00%3A00Z&ToUtc=2026-11-01T00%3A00%3A00Z",
    "Page=0",
    "Page=-1",
    "PageSize=101",
    "PageSize=abc",
  ])("rejects %s before calling the backend", async (query) => {
    const response = await GET(new Request(`${bff}?${query}`));

    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(sent).toHaveLength(0);
  });
});

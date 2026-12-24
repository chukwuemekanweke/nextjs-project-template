import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import { ApiError } from "../client";
import {
  adminAuditActions,
  adminAuditTargetTypes,
  isAdminAuditQueryableAction,
  isAdminAuditTargetType,
  validateAdminAuditLogsQuery,
  type AdminAuditLogPage,
} from "./contracts";

const base = "http://api.test";
const path = `${base}/api/v1/admin/audit-logs`;
const server = setupServer();
const client = () => createApiClient({ baseUrl: base });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const page: AdminAuditLogPage = {
  items: [
    {
      action: "users.locked",
      actor: {
        displayName: "Example Administrator",
        stakeholderId: null,
        userId: "019abc00-0000-7000-8000-000000000002",
      },
      actorTenantId: "019abc00-0000-7000-8000-000000000005",
      changes: {
        isAdministrativelyLocked: { current: true, previous: false },
        roles: { current: ["Admin"], previous: null },
      },
      correlationId: "example-correlation-id",
      flowId: null,
      id: "019abc00-0000-7000-8000-000000000001",
      occurredAtUtc: "2026-11-24T16:02:00+00:00",
      reason: "Suspected account takeover",
      target: {
        displayName: null,
        id: "019abc00-0000-7000-8000-000000000004",
        type: "User",
      },
      targetTenantId: null,
    },
  ],
  nextCursor: "opaque-next",
};

describe("admin audit log operations", () => {
  it("GETs the journal with every supported filter, URL-encoded", async () => {
    let url: URL | undefined;
    server.use(
      http.get(path, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json(page);
      }),
    );

    const result = await client().adminAuditLogs.list({
      action: "users.roles.assigned",
      actorUserId: "019abc00-0000-7000-8000-000000000002",
      correlationId: "corr/1 &x=2",
      cursor: "opaque/+ token",
      fromUtc: "2026-11-01T00:00:00.000Z",
      limit: 20,
      search: "50% off & more",
      targetId: "019abc00-0000-7000-8000-000000000004",
      targetType: "User",
      tenantId: "019abc00-0000-7000-8000-000000000005",
      toUtc: "2026-12-01T00:00:00.000Z",
    });

    expect(Object.fromEntries(url!.searchParams)).toEqual({
      Action: "users.roles.assigned",
      ActorUserId: "019abc00-0000-7000-8000-000000000002",
      CorrelationId: "corr/1 &x=2",
      Cursor: "opaque/+ token",
      FromUtc: "2026-11-01T00:00:00.000Z",
      Limit: "20",
      Search: "50% off & more",
      TargetId: "019abc00-0000-7000-8000-000000000004",
      TargetType: "User",
      TenantId: "019abc00-0000-7000-8000-000000000005",
      ToUtc: "2026-12-01T00:00:00.000Z",
    });
    expect(url!.search).toContain("Search=50%25+off+%26+more");
    // `changes` stays structured JSON with its primitive types intact.
    expect(result).toEqual(page);
    expect(result.items[0]!.changes!.isAdministrativelyLocked!.current).toBe(
      true,
    );
  });

  it("omits absent and empty filters", async () => {
    let url: URL | undefined;
    server.use(
      http.get(path, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({ ...page, items: [] });
      }),
    );

    await client().adminAuditLogs.list({
      action: "",
      correlationId: "",
      search: "",
    });

    expect(Object.fromEntries(url!.searchParams)).toEqual({});
  });

  it("POSTs export filters without pagination and forces the idempotency key", async () => {
    const key = "019abc00-0000-7000-8000-000000000099";
    server.use(
      http.post(`${path}/export`, async ({ request }) => {
        expect(request.headers.get("Idempotency-Key")).toBe(key);
        expect(await request.json()).toEqual({
          action: "users.locked",
          fromUtc: "2026-11-01T00:00:00Z",
          toUtc: "2026-12-01T00:00:00Z",
        });
        return HttpResponse.json(
          { exportId: key, status: "Pending" },
          { status: 202 },
        );
      }),
    );
    await expect(
      client().adminAuditLogs.requestExport(
        {
          action: "users.locked",
          fromUtc: "2026-11-01T00:00:00Z",
          toUtc: "2026-12-01T00:00:00Z",
        },
        key,
        { headers: { "Idempotency-Key": "ignored" } },
      ),
    ).resolves.toEqual({ exportId: key, status: "Pending" });
  });

  it.each([
    [400, "validation"],
    [403, "forbidden"],
  ] as const)(
    "normalizes HTTP %s problems as %s errors",
    async (status, kind) => {
      server.use(
        http.get(path, () =>
          HttpResponse.json(
            {
              code: status === 400 ? "validation_failed" : "forbidden",
              correlationId: "c-1",
              errors:
                status === 400
                  ? { Search: ["Search must contain between 2 and 100."] }
                  : undefined,
              status,
              title: "Problem",
            },
            {
              headers: { "content-type": "application/problem+json" },
              status,
            },
          ),
        ),
      );

      const error = await client()
        .adminAuditLogs.list({ search: "x" })
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ kind, status });
    },
  );

  it("mirrors the backend action and target type catalogs", () => {
    expect(adminAuditActions).toContain("users.sessions.revoked-all");
    expect(adminAuditActions).toContain(
      "subscriptions.purchase-fulfillment-retry-requested",
    );
    expect(new Set(adminAuditActions).size).toBe(adminAuditActions.length);
    expect(adminAuditTargetTypes).toEqual([
      "User",
      "AuthenticationSession",
      "Subscription",
      "SubscriptionPlan",
      "Provider",
      "PaymentProvider",
    ]);
    expect(isAdminAuditQueryableAction("users.locked")).toBe(true);
    expect(isAdminAuditQueryableAction("users.deleted")).toBe(false);
    expect(isAdminAuditTargetType("Tenant")).toBe(false);
  });

  it("accepts a valid query and reports each backend rule violation", () => {
    const guid = "019abc00-0000-7000-8000-000000000004";
    expect(
      validateAdminAuditLogsQuery({
        action: "users.locked",
        actorUserId: guid,
        fromUtc: "2026-11-01T00:00:00Z",
        limit: 100,
        search: "ab",
        targetType: "User",
        toUtc: "2026-11-02T00:00:00+01:00",
      }),
    ).toEqual({});
    expect(
      validateAdminAuditLogsQuery({
        action: "users.deleted",
        actorUserId: "00000000-0000-0000-0000-000000000000",
        correlationId: "x".repeat(129),
        limit: 101,
        search: " a ",
        targetId: "not-a-guid",
        targetType: "Tenant",
        tenantId: "nope",
        toUtc: "2026-11-01",
      }),
    ).toEqual({
      action: expect.any(String),
      actorUserId: expect.any(String),
      correlationId: expect.any(String),
      limit: expect.any(String),
      search: expect.any(String),
      targetId: expect.any(String),
      targetType: expect.any(String),
      tenantId: expect.any(String),
      toUtc: expect.any(String),
    });
    expect(
      validateAdminAuditLogsQuery({
        fromUtc: "2026-11-02T00:00:00Z",
        toUtc: "2026-11-02T00:00:00Z",
      }),
    ).toEqual({ toUtc: "The end must be later than the start." });
    expect(validateAdminAuditLogsQuery({ search: "x".repeat(101) })).toEqual({
      search: expect.any(String),
    });
  });
});

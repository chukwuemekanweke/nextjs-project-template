import type { AdminAuditLogItem } from "@template/api-client/admin-audit-logs";
import { describe, expect, it } from "vitest";
import { formatAuditValue, mapAuditRecord } from "./audit-mappers";
import {
  DEFAULT_AUDIT_FILTERS,
  auditActionLabel,
  auditUrlSearchParams,
  buildAuditQuery,
  hasActiveAuditFilters,
  parseAuditFilters,
  parseAuditCursor,
} from "./audit-model";

const now = new Date("2026-11-30T15:45:00Z");
const guid = "019abc00-0000-7000-8000-000000000004";

describe("audit query", () => {
  it("sends the preset period as [first day 00:00Z, day after today 00:00Z)", () => {
    const { errors, query } = buildAuditQuery(
      DEFAULT_AUDIT_FILTERS,
      undefined,
      now,
    );
    expect(errors).toEqual({});
    expect(query).toEqual({
      fromUtc: "2026-11-01T00:00:00.000Z",
      limit: 20,
      toUtc: "2026-12-01T00:00:00.000Z",
    });
  });

  it("includes the whole selected end day of a custom range (exclusive bound)", () => {
    const { query } = buildAuditQuery(
      {
        ...DEFAULT_AUDIT_FILTERS,
        from: "2024-02-28",
        range: "custom",
        to: "2024-02-29",
      },
      undefined,
      now,
    );
    expect(query.fromUtc).toBe("2024-02-28T00:00:00.000Z");
    // An event at 2024-02-29T23:59:59Z is before this exclusive bound.
    expect(query.toUtc).toBe("2024-03-01T00:00:00.000Z");
  });

  it("allows a single-day custom range", () => {
    const { errors, query } = buildAuditQuery(
      {
        ...DEFAULT_AUDIT_FILTERS,
        from: "2026-12-31",
        range: "custom",
        to: "2026-12-31",
      },
      undefined,
      now,
    );
    expect(errors).toEqual({});
    expect(query.toUtc).toBe("2027-01-01T00:00:00.000Z");
  });

  it("maps every filter and omits empty ones", () => {
    const { errors, query } = buildAuditQuery(
      {
        ...DEFAULT_AUDIT_FILTERS,
        action: "users.locked",
        actorUserId: guid,
        correlationId: "corr-1",
        query: "  takeover ",
        targetId: guid,
        targetType: "User",
        tenantId: guid,
      },
      "opaque-3",
      now,
    );
    expect(errors).toEqual({});
    expect(query).toMatchObject({
      action: "users.locked",
      actorUserId: guid,
      correlationId: "corr-1",
      cursor: "opaque-3",
      search: "takeover",
      targetId: guid,
      targetType: "User",
      tenantId: guid,
    });
    expect(
      Object.keys(buildAuditQuery(DEFAULT_AUDIT_FILTERS, undefined, now).query),
    ).not.toContain("search");
  });

  it("reports invalid filters instead of building a request", () => {
    const { errors } = buildAuditQuery(
      {
        ...DEFAULT_AUDIT_FILTERS,
        action: "users.deleted",
        actorUserId: "nope",
        from: "2026-11-10",
        query: "a",
        range: "custom",
        targetType: "Tenant",
        tenantId: "00000000-0000-0000-0000-000000000000",
        to: "2026-11-01",
      },
      undefined,
      now,
    );
    expect(Object.keys(errors).sort()).toEqual([
      "action",
      "actorUserId",
      "query",
      "range",
      "targetType",
      "tenantId",
    ]);
  });
});

describe("audit URL state", () => {
  it("round-trips filters and the opaque cursor, omitting defaults", () => {
    const filters = {
      ...DEFAULT_AUDIT_FILTERS,
      action: "users.locked",
      actorUserId: guid,
      from: "2026-11-01",
      query: "lock",
      range: "custom" as const,
      to: "2026-11-02",
    };
    const params = auditUrlSearchParams(filters, "opaque/+ token");
    expect(params.toString()).toBe(
      `action=users.locked&actor=${guid}&from=2026-11-01&q=lock&range=custom&to=2026-11-02&cursor=opaque%2F%2B+token`,
    );
    expect(parseAuditFilters(params)).toEqual(filters);
    expect(parseAuditCursor(params)).toBe("opaque/+ token");
    expect(auditUrlSearchParams(DEFAULT_AUDIT_FILTERS).toString()).toBe("");
    expect(hasActiveAuditFilters(DEFAULT_AUDIT_FILTERS)).toBe(false);
  });

  it("falls back to safe filter defaults and ignores obsolete pages", () => {
    const params = new URLSearchParams("range=1y&page=-3&from=2026-01-01");
    expect(parseAuditFilters(params)).toMatchObject({
      from: "",
      range: "30d",
    });
    expect(parseAuditCursor(params)).toBeUndefined();
  });

  it("keeps an invalid identifier so it can be reported", () => {
    expect(parseAuditFilters(new URLSearchParams("tenant=nope")).tenantId).toBe(
      "nope",
    );
  });
});

describe("audit mapping", () => {
  const item: AdminAuditLogItem = {
    action: "users.roles.assigned",
    actor: {
      displayName: "Example Administrator",
      stakeholderId: "s-1",
      userId: "u-1",
    },
    actorTenantId: "actor-tenant",
    changes: {
      roles: { current: ["Admin", "Support"], previous: [] },
      count: { current: 2, previous: "2" },
    },
    correlationId: "corr",
    flowId: "flow",
    id: "event-1",
    occurredAtUtc: "2026-11-24T16:02:00+00:00",
    reason: null,
    target: { displayName: null, id: "t-1", type: "User" },
    targetTenantId: null,
  };

  it("keeps actor and target identifiers and tenants apart", () => {
    expect(mapAuditRecord(item)).toMatchObject({
      actorStakeholderId: "s-1",
      actorTenantId: "actor-tenant",
      actorUserId: "u-1",
      reason: null,
      targetName: null,
      targetTenantId: null,
    });
  });

  it("keeps change values with their JSON types", () => {
    expect(mapAuditRecord(item).changes).toEqual([
      { current: ["Admin", "Support"], field: "roles", previous: [] },
      { current: 2, field: "count", previous: "2" },
    ]);
    expect(mapAuditRecord({ ...item, changes: null }).changes).toBeNull();
  });

  it("formats values so null, booleans, numbers and strings stay distinct", () => {
    expect(formatAuditValue(null)).toBe("null");
    expect(formatAuditValue("null")).toBe('"null"');
    expect(formatAuditValue(true)).toBe("true");
    expect(formatAuditValue("true")).toBe('"true"');
    expect(formatAuditValue(1)).toBe("1");
    expect(formatAuditValue("1")).toBe('"1"');
    expect(formatAuditValue({ a: [1] })).toBe('{\n  "a": [\n    1\n  ]\n}');
    expect(formatAuditValue("<img src=x onerror=alert(1)>")).toBe(
      '"<img src=x onerror=alert(1)>"',
    );
  });

  it("labels known actions and leaves unknown ones as returned", () => {
    expect(auditActionLabel("users.sessions.revoked-all")).toBe(
      "All sessions revoked",
    );
    expect(auditActionLabel("workspaces.archived")).toBe("workspaces.archived");
  });
});

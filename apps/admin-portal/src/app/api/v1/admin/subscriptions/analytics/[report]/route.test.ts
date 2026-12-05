import { ApiError } from "@template/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const analytics = vi.hoisted(() => ({
  plans: vi.fn(),
  renewalRecords: vi.fn(),
  renewals: vi.fn(),
  statuses: vi.fn(),
  subscriptions: vi.fn(),
  summary: vi.fn(),
  timeline: vi.fn(),
}));
vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: async () => ({
    adminSubscriptionAnalytics: analytics,
  }),
}));

import { parseSubscriptionAnalyticsRequest } from "../analytics-request";
import { GET } from "./route";

const base = "https://admin.test/api/v1/admin/subscriptions/analytics";
const planId = "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33";
const tenantId = "0d3c3a0e-6f0a-4b55-9b8c-2f7d1e6a9c01";
const currencyId = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";
const call = (report: string, query = "") =>
  GET(new Request(`${base}/${report}${query}`), {
    params: Promise.resolve({ report }),
  });

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
const CORRELATION_ID = "0HN8KQ3M2J1VB:00000001";
const FLOW_ID = "019a8ef81b217c82b939d15c10773f13";

const apiError = (status: number, kind: ApiError["kind"]) =>
  new ApiError({
    code: status === 401 ? "invalid_access_token" : "forbidden",
    correlationId: CORRELATION_ID,
    flowId: FLOW_ID,
    kind,
    safeMessage: "Request failed.",
    status,
    title: status === 401 ? "Unauthorized" : "Forbidden",
    traceId: TRACE_ID,
  });

describe("admin subscription analytics BFF", () => {
  beforeEach(() => {
    for (const fn of Object.values(analytics)) fn.mockReset();
  });

  it("forwards only allowlisted, validated filters as DateOnly values", () => {
    expect(
      parseSubscriptionAnalyticsRequest(
        `${base}/timeline?From=2024-02-01&To=2024-02-29&PlanId=${planId}&OwnerType=Tenant&TenantId=${tenantId}&CurrencyId=${currencyId}&Interval=Week&PaymentStatus=Failed&accessToken=secret`,
        "timeline",
      ),
    ).toEqual({
      interval: "Week",
      ok: true,
      query: {
        currencyId,
        from: "2024-02-01",
        ownerType: "Tenant",
        planId,
        tenantId,
        to: "2024-02-29",
      },
    });
  });

  it("ignores the interval outside the timeline report", () => {
    const parsed = parseSubscriptionAnalyticsRequest(
      `${base}/summary?Interval=Hour`,
      "summary",
    );
    expect(parsed).toMatchObject({ ok: true, query: {} });
  });

  it.each([
    ["an impossible date", "?From=2024-02-30&To=2024-03-01"],
    ["a timestamp", "?From=2024-02-01T00:00:00Z&To=2024-02-02"],
    ["a reversed range", "?From=2024-03-02&To=2024-03-01"],
    ["a single bound", "?From=2024-03-01"],
    ["a range over 366 days", "?From=2024-01-01&To=2025-01-01"],
    ["a malformed plan", "?PlanId=basic"],
    ["an empty GUID", "?CurrencyId=00000000-0000-0000-0000-000000000000"],
    ["a currency code", "?CurrencyId=NGN"],
    ["a malformed tenant", "?TenantId=123"],
    ["an unknown owner type", "?OwnerType=User"],
    ["a lowercase owner type", "?OwnerType=tenant"],
  ])("rejects %s before calling the API", async (_, query) => {
    const response = await call("summary", query);
    expect(response.status).toBe(400);
    expect(analytics.summary).not.toHaveBeenCalled();
  });

  it("accepts exactly 366 inclusive days", async () => {
    analytics.summary.mockResolvedValue({ revenues: [] });
    const response = await call("summary", "?From=2024-01-01&To=2024-12-31");
    expect(response.status).toBe(200);
  });

  it("rejects an unsupported timeline interval", async () => {
    const response = await call("timeline", "?Interval=Hour");
    expect(response.status).toBe(400);
    expect(analytics.timeline).not.toHaveBeenCalled();
  });

  it("serves only the five documented reports", async () => {
    expect((await call("providers")).status).toBe(404);
  });

  it("passes the timeline interval and returns the backend body", async () => {
    analytics.timeline.mockResolvedValue({ buckets: [], interval: "Month" });
    const response = await call(
      "timeline",
      "?From=2026-01-01&To=2026-11-30&Interval=Month",
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      buckets: [],
      interval: "Month",
    });
    expect(analytics.timeline).toHaveBeenCalledWith({
      currencyId: undefined,
      from: "2026-01-01",
      interval: "Month",
      ownerType: undefined,
      planId: undefined,
      tenantId: undefined,
      to: "2026-11-30",
    });
  });

  it.each(["summary", "renewals", "plans", "statuses"] as const)(
    "reads the %s report with the validated query",
    async (report) => {
      analytics[report].mockResolvedValue({ ok: report });
      const response = await call(
        report,
        `?From=2026-11-01&To=2026-11-30&PlanId=${planId}`,
      );
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ ok: report });
      expect(analytics[report]).toHaveBeenCalledWith(
        expect.objectContaining({ from: "2026-11-01", planId }),
      );
    },
  );

  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
  ] as const)(
    "propagates a backend %i without leaking credentials",
    async (status, kind) => {
      analytics.plans.mockRejectedValue(apiError(status, kind));
      const response = await call("plans");
      expect(response.status).toBe(status);
      const body = (await response.json()) as Record<string, unknown>;
      expect(response.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      expect(response.headers.get("x-flow-id")).toBe(FLOW_ID);
      expect(body).toMatchObject({
        code: status === 401 ? "invalid_access_token" : "forbidden",
        correlationId: CORRELATION_ID,
        flowId: FLOW_ID,
        status,
        traceId: TRACE_ID,
      });
      // The stable code may name a token (`invalid_access_token`); nothing
      // else in the problem may.
      expect(JSON.stringify({ ...body, code: undefined })).not.toMatch(
        /token|authorization|bearer/i,
      );
    },
  );

  it("maps an unexpected failure to a generic 500", async () => {
    analytics.statuses.mockRejectedValue(new Error("socket hang up"));
    const response = await call("statuses");
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body).toMatchObject({ code: "internal_error", status: 500 });
    expect(JSON.stringify(body)).not.toContain("socket");
  });

  describe("drill-downs", () => {
    it("forwards the metric, status and page with the validated filters", async () => {
      analytics.subscriptions.mockResolvedValue({ items: [], totalCount: 0 });
      const response = await call(
        "subscriptions",
        `?From=2026-11-01&To=2026-11-30&TenantId=${tenantId}&Metric=Status&Status=Expired&Cursor=YWJj%2B%2F%3D&Limit=20&accessToken=secret`,
      );
      expect(response.status).toBe(200);
      expect(analytics.subscriptions).toHaveBeenCalledWith({
        currencyId: undefined,
        cursor: "YWJj+/=",
        from: "2026-11-01",
        limit: 20,
        metric: "Status",
        ownerType: undefined,
        planId: undefined,
        status: "Expired",
        tenantId,
        to: "2026-11-30",
      });
    });

    it("forwards the outcome for renewal records", async () => {
      analytics.renewalRecords.mockResolvedValue({ items: [], totalCount: 3 });
      const response = await call(
        "renewal-records",
        "?From=2026-11-01&To=2026-11-30&Outcome=Failed",
      );
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        items: [],
        totalCount: 3,
      });
      expect(analytics.renewalRecords).toHaveBeenCalledWith(
        expect.objectContaining({ from: "2026-11-01", outcome: "Failed" }),
      );
    });

    it.each([
      ["subscriptions", "a missing metric", ""],
      ["subscriptions", "an unknown metric", "?Metric=Revenue"],
      ["subscriptions", "Status without a status", "?Metric=Status"],
      ["subscriptions", "an unknown status", "?Metric=Status&Status=PastDue"],
      [
        "subscriptions",
        "a status with another metric",
        "?Metric=Active&Status=Active",
      ],
      ["subscriptions", "a zero limit", "?Metric=Active&Limit=0"],
      ["subscriptions", "a limit over 100", "?Metric=Active&Limit=101"],
      [
        "subscriptions",
        "a malformed cursor",
        "?Metric=Active&Cursor=%3Cscript%3E",
      ],
      [
        "subscriptions",
        "an invalid range",
        "?Metric=Active&From=2026-11-30&To=2026-11-01",
      ],
      ["renewal-records", "a missing outcome", ""],
      ["renewal-records", "a non-terminal outcome", "?Outcome=Pending"],
    ] as const)("rejects %s with %s", async (report, _case, query) => {
      const response = await call(report, query);
      expect(response.status).toBe(400);
      expect(analytics.subscriptions).not.toHaveBeenCalled();
      expect(analytics.renewalRecords).not.toHaveBeenCalled();
    });

    it("propagates a backend 403 for a missing record permission", async () => {
      analytics.subscriptions.mockRejectedValue(apiError(403, "forbidden"));
      const response = await call("subscriptions", "?Metric=Active");
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toMatchObject({
        code: "forbidden",
        traceId: TRACE_ID,
      });
    });
  });
});

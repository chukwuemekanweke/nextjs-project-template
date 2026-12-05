import { ApiError } from "@template/api-client";
import { describe, expect, it } from "vitest";
import {
  bucketRange,
  drillDownCriteria,
  drillDownDescription,
  drillDownEmptyMessage,
  drillDownKey,
  drillDownStatus,
  drillDownTitle,
  renewalsDrillDownQuery,
  subscriptionsDrillDownQuery,
  type SubscriptionsDrillDown,
} from "./subscription-analytics-drilldown";
import {
  DRILL_DOWN_PAGE_SIZE,
  drillDownReadState,
} from "./subscription-analytics-drilldown-dialog";
import type { SubscriptionAnalyticsFilters } from "./subscription-analytics-model";

const range = { end: "2026-11-30", start: "2026-11-01" };
const PLAN = "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33";
const OTHER_PLAN = "7e2a1c3b-4d5e-4f60-8a71-92b3c4d5e6f7";
const TENANT = "1a1a1a1a-2b2b-4c3c-8d4d-5e5e5e5e5e5e";
const filters: SubscriptionAnalyticsFilters = {
  currency: "",
  customRange: { end: "2026-10-31", start: "2026-10-01" },
  interval: "week",
  owner: "Tenant",
  plan: OTHER_PLAN,
  range: "custom",
  tenant: TENANT,
};

const active: SubscriptionsDrillDown = {
  kind: "subscriptions",
  metric: "Active",
  range,
};

describe("drill-down model", () => {
  it("names each figure after the backend definition", () => {
    expect(drillDownTitle(active)).toBe("Active subscriptions");
    expect(drillDownTitle({ ...active, metric: "PastDue" })).toBe(
      "Past-due subscriptions",
    );
    expect(
      drillDownTitle({ ...active, metric: "Status", status: "Expired" }),
    ).toBe("Expired subscriptions");
    expect(
      drillDownTitle({ ...active, plan: { id: PLAN, name: "Basic" } }),
    ).toBe("Basic plan subscriptions");
    expect(drillDownTitle({ kind: "renewals", outcome: "Failed", range })).toBe(
      "Failed renewals",
    );
    expect(drillDownDescription(active)).toContain(
      "active at the end of 30 Nov 2026 (UTC)",
    );
    expect(
      drillDownDescription({ ...active, metric: "Status", status: "Active" }),
    ).toContain("Cancellation at period end is not a status");
  });

  it("states a figure-specific empty message", () => {
    expect(drillDownEmptyMessage({ ...active, metric: "PastDue" })).toBe(
      "No past-due subscriptions match the selected filters.",
    );
    expect(
      drillDownEmptyMessage({ kind: "renewals", outcome: "Successful", range }),
    ).toBe("No successful renewals match the selected filters.");
  });

  it("lists defining criteria first and the inherited filters after", () => {
    expect(
      drillDownCriteria(
        { ...active, metric: "New", period: "Week of 2 Nov" },
        { owner: "Tenant", tenant: "Acme" },
      ),
    ).toEqual([
      { defining: true, label: "Period", value: expect.any(String) },
      { defining: true, label: "Metric", value: "New" },
      { defining: false, label: "Plan", value: "All" },
      { defining: false, label: "Owner", value: "Tenant" },
      { defining: false, label: "Tenant", value: "Acme" },
      { defining: false, label: "Currency", value: "All" },
    ]);
    const snapshot = drillDownCriteria(
      { ...active, plan: { id: PLAN, name: "Basic" } },
      { plan: "Pro" },
    );
    expect(snapshot[0]).toEqual({
      defining: true,
      label: "Snapshot",
      value: "End of 30 Nov 2026 (UTC)",
    });
    // A plan segment defines the plan; it is not the inherited filter.
    expect(snapshot).toContainEqual({
      defining: true,
      label: "Plan",
      value: "Basic",
    });
  });

  it("inherits the dashboard filters with the drill-down's days and plan", () => {
    expect(
      subscriptionsDrillDownQuery(
        { ...active, metric: "Status", status: "Cancelled" },
        filters,
      ),
    ).toEqual({
      currencyId: undefined,
      from: "2026-11-01",
      metric: "Status",
      ownerType: "Tenant",
      planId: OTHER_PLAN,
      status: "Cancelled",
      tenantId: TENANT,
      to: "2026-11-30",
    });
    expect(
      subscriptionsDrillDownQuery(
        { ...active, plan: { id: PLAN, name: "Basic" } },
        filters,
      ),
    ).toMatchObject({ metric: "Active", planId: PLAN });
    expect(subscriptionsDrillDownQuery(active, filters)).not.toHaveProperty(
      "status",
    );
    expect(
      renewalsDrillDownQuery(
        { kind: "renewals", outcome: "Failed", range },
        filters,
      ),
    ).toMatchObject({
      from: "2026-11-01",
      outcome: "Failed",
      to: "2026-11-30",
    });
  });

  it("clamps a calendar bucket to the reporting period", () => {
    expect(
      bucketRange(
        { periodEnd: "2026-11-01", periodStart: "2026-10-26" },
        range,
      ),
    ).toEqual({ end: "2026-11-01", start: "2026-11-01" });
    expect(
      bucketRange(
        { periodEnd: "2026-12-06", periodStart: "2026-11-30" },
        range,
      ),
    ).toEqual({ end: "2026-11-30", start: "2026-11-30" });
  });

  it("gives every distinct figure its own key", () => {
    expect(drillDownKey(active)).not.toBe(
      drillDownKey({ ...active, metric: "New" }),
    );
    expect(drillDownKey(active)).toBe(drillDownKey({ ...active }));
  });

  it("accepts only the statuses the endpoint knows", () => {
    expect(drillDownStatus("Expired")).toBe("Expired");
    expect(drillDownStatus("OnHold")).toBeUndefined();
  });
});

describe("drillDownReadState", () => {
  const apiError = (status: number, kind: ApiError["kind"]) =>
    new ApiError({
      correlationId: "0HN8:9",
      kind,
      safeMessage: "Request failed.",
      status,
      title: "Problem",
    });
  const failed = (error: unknown) => ({
    data: undefined,
    error,
    isPending: false,
  });

  it("returns loading and ready pages from the backend total and cursor", () => {
    expect(
      drillDownReadState({ data: undefined, error: null, isPending: true }, 2),
    ).toEqual({ page: 2, state: "loading" });
    expect(
      drillDownReadState(
        {
          data: { items: [{ id: 1 }], nextCursor: "abc", totalCount: 11 },
          error: null,
          isPending: false,
        },
        1,
      ),
    ).toEqual({
      hasNextPage: true,
      page: 1,
      pageSize: DRILL_DOWN_PAGE_SIZE,
      rows: [{ id: 1 }],
      state: "ready",
      totalCount: 11,
    });
  });

  it("explains a missing record permission separately from the totals", () => {
    expect(drillDownReadState(failed(apiError(403, "forbidden")), 1)).toEqual({
      message:
        "You can see these totals but not the records behind them. Viewing them also needs the subscriptions.read permission. Request ID: 0HN8:9.",
      state: "forbidden",
    });
  });

  it.each([
    [401, "unauthorized", "Your session has expired."],
    [400, "validation", "These filters were not accepted."],
    [0, "network", "could not be reached"],
    [503, "server", "could not be loaded"],
  ] as const)("maps a %i (%s) to its own message", (status, kind, text) => {
    const state = drillDownReadState(failed(apiError(status, kind)), 1);
    expect(state.state).toBe("error");
    expect(state.state === "error" && state.message).toContain(text);
  });
});

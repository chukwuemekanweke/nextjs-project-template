import { describe, expect, it } from "vitest";
import {
  isValidSubscriptionAnalyticsRange,
  readSubscriptionAnalyticsFilters,
  serializeSubscriptionAnalyticsFilters,
  subscriptionAnalyticsQuery,
  subscriptionAnalyticsTimelineQuery,
  subscriptionsListHref,
} from "./subscription-analytics-url";
import { parseSubscriptionFilters } from "../admin-subscriptions/subscriptions-model";

const now = new Date("2026-11-30T15:00:00Z");
const planId = "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33";
const currencyId = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";
const read = (query: string) =>
  readSubscriptionAnalyticsFilters(new URLSearchParams(query), now);

describe("subscription analytics URL state", () => {
  it("defaults to the last 30 UTC days by day, for every plan, owner and currency", () => {
    expect(read("")).toEqual({
      currency: "",
      customRange: { end: "2026-11-30", start: "2026-11-01" },
      interval: "day",
      owner: "",
      plan: "",
      range: "30d",
      tenant: "",
    });
  });

  it("round-trips every supported filter", () => {
    const tenantId = "1a1a1a1a-2b2b-4c3c-8d4d-5e5e5e5e5e5e";
    const query = `range=custom&from=2026-01-01&to=2026-06-30&interval=month&plan=${planId}&owner=Tenant&tenant=${tenantId}&currencyId=${currencyId}`;
    const filters = read(query);
    expect(filters).toEqual({
      currency: currencyId,
      customRange: { end: "2026-06-30", start: "2026-01-01" },
      interval: "month",
      owner: "Tenant",
      plan: planId,
      range: "custom",
      tenant: tenantId,
    });
    expect(read(serializeSubscriptionAnalyticsFilters(filters))).toEqual(
      filters,
    );
    expect(serializeSubscriptionAnalyticsFilters(filters)).toBe(query);
  });

  it("keeps presets compact and omits defaults", () => {
    expect(serializeSubscriptionAnalyticsFilters(read("range=90d"))).toBe(
      "range=90d",
    );
  });

  it.each([
    ["an impossible date", "range=custom&from=2026-02-30&to=2026-03-01"],
    ["a reversed range", "range=custom&from=2026-03-02&to=2026-03-01"],
    ["a timestamp", "range=custom&from=2026-03-01T00:00:00Z&to=2026-03-02"],
    ["a range over 366 days", "range=custom&from=2025-01-01&to=2026-01-02"],
  ])("falls back to 30 days for %s", (_, query) => {
    const filters = read(query);
    expect(filters.range).toBe("30d");
    expect(subscriptionAnalyticsQuery(filters, now)).toMatchObject({
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });

  it("drops invalid ids, owner types and intervals instead of forwarding them", () => {
    const filters = read(
      "plan=basic&currencyId=NGN&owner=User&interval=hour&range=1y",
    );
    expect(filters).toMatchObject({
      currency: "",
      interval: "day",
      owner: "",
      plan: "",
      range: "30d",
    });
    expect(read("plan=00000000-0000-0000-0000-000000000000").plan).toBe("");
    expect(subscriptionAnalyticsQuery(filters, now)).toEqual({
      currencyId: undefined,
      from: "2026-11-01",
      ownerType: undefined,
      planId: undefined,
      to: "2026-11-30",
    });
  });

  it("never serializes an invalid custom range or unsupported value", () => {
    expect(
      serializeSubscriptionAnalyticsFilters({
        ...read(""),
        currency: "NGN",
        customRange: { end: "2026-01-01", start: "2026-02-01" },
        owner: "User" as never,
        plan: "basic",
        range: "custom",
      }),
    ).toBe("range=30d");
  });

  it("accepts exactly 366 inclusive days", () => {
    expect(
      isValidSubscriptionAnalyticsRange({
        end: "2024-12-31",
        start: "2024-01-01",
      }),
    ).toBe(true);
    expect(
      isValidSubscriptionAnalyticsRange({
        end: "2025-01-01",
        start: "2024-01-01",
      }),
    ).toBe(false);
  });

  it("builds the same DateOnly query for every report and adds the interval to the timeline", () => {
    const filters = read(
      `range=7d&interval=week&plan=${planId}&owner=Stakeholder&currencyId=${currencyId}`,
    );
    const query = {
      currencyId,
      from: "2026-11-24",
      ownerType: "Stakeholder",
      planId,
      to: "2026-11-30",
    };
    expect(subscriptionAnalyticsQuery(filters, now)).toEqual(query);
    expect(subscriptionAnalyticsTimelineQuery(filters, now)).toEqual({
      ...query,
      interval: "Week",
    });
    for (const [value, backend] of [
      ["day", "Day"],
      ["month", "Month"],
      ["year", "Year"],
    ] as const) {
      expect(
        subscriptionAnalyticsTimelineQuery({ ...filters, interval: value }, now)
          .interval,
      ).toBe(backend);
    }
  });
});

describe("subscriptions drill-down", () => {
  it("writes only filters the subscriptions list understands", () => {
    const href = subscriptionsListHref({
      owner: "Tenant",
      plan: planId,
      status: "Active",
    });
    expect(href).toBe(
      `/subscriptions?status=Active&plan=${planId}&owner=Tenant`,
    );
    // The destination reads back the same plan, owner and status.
    expect(
      parseSubscriptionFilters(new URLSearchParams(href.split("?")[1])),
    ).toEqual({
      ownerType: "Tenant",
      plan: planId,
      renewal: "",
      status: "Active",
    });
  });

  it("links the plain list without filters and never writes dates or currency", () => {
    expect(subscriptionsListHref({})).toBe("/subscriptions");
    expect(subscriptionsListHref({ owner: "User", plan: "basic" })).toBe(
      "/subscriptions",
    );
    expect(
      subscriptionsListHref({ plan: planId, owner: "Stakeholder" }),
    ).not.toMatch(/from|to=|currency|range/);
  });
});

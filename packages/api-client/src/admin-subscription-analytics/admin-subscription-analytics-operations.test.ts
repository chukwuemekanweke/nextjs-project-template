import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import { ApiError } from "../client";
import {
  adminSubscriptionAnalyticsDrillDownOperations,
  adminSubscriptionAnalyticsOperations,
} from "./contracts";

const base = "http://api.test";
const analytics = `${base}/api/v1/admin/subscriptions/analytics`;
const server = setupServer();
const client = () => createApiClient({ baseUrl: base });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const planId = "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33";
const tenantId = "0d3c3a0e-6f0a-4b55-9b8c-2f7d1e6a9c01";
const currencyId = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";

const filters = {
  currencyId,
  from: "2024-02-01",
  ownerType: "Tenant",
  planId,
  tenantId,
  to: "2024-02-29",
} as const;

const expectedParams = {
  CurrencyId: currencyId,
  From: "2024-02-01",
  OwnerType: "Tenant",
  PlanId: planId,
  TenantId: tenantId,
  To: "2024-02-29",
};

const paramsOf = (request: Request) =>
  Object.fromEntries(new URL(request.url).searchParams);

describe("admin subscription analytics operations", () => {
  it("declares the five documented GET reports", () => {
    expect(adminSubscriptionAnalyticsOperations).toEqual({
      plans: {
        method: "GET",
        path: "/api/v1/admin/subscriptions/analytics/plans",
      },
      renewals: {
        method: "GET",
        path: "/api/v1/admin/subscriptions/analytics/renewals",
      },
      statuses: {
        method: "GET",
        path: "/api/v1/admin/subscriptions/analytics/statuses",
      },
      summary: {
        method: "GET",
        path: "/api/v1/admin/subscriptions/analytics/summary",
      },
      timeline: {
        method: "GET",
        path: "/api/v1/admin/subscriptions/analytics/timeline",
      },
    });
  });

  it("sends DateOnly bounds and exact filter names, and preserves decimals", async () => {
    const response = {
      activeSubscriptions: 12,
      cancelAtPeriodEndSubscriptions: 2,
      churnedSubscriptions: 1,
      failedRenewals: 1,
      from: "2024-02-01",
      newSubscriptions: 4,
      pastDueSubscriptions: 0,
      renewalSuccessRate: 66.67,
      revenues: [
        {
          arr: 999_999.996,
          currencyCode: "NGN",
          currencyId,
          mrr: 83_333.333,
        },
      ],
      snapshotAtUtc: "2024-02-29T23:59:59.9999999+00:00",
      successfulRenewals: 2,
      to: "2024-02-29",
    };
    server.use(
      http.get(`${analytics}/summary`, ({ request }) => {
        expect(paramsOf(request)).toEqual(expectedParams);
        return HttpResponse.json(response);
      }),
    );

    const result = await client().adminSubscriptionAnalytics.summary(filters);
    expect(result).toEqual(response);
    // Fractional minor units and rates are passed through, never rounded.
    expect(result.revenues[0]?.mrr).toBe(83_333.333);
    expect(result.renewalSuccessRate).toBe(66.67);
  });

  it("adds the interval only to the timeline request", async () => {
    server.use(
      http.get(`${analytics}/timeline`, ({ request }) => {
        expect(paramsOf(request)).toEqual({
          From: "2024-02-01",
          Interval: "Week",
          To: "2024-02-29",
        });
        return HttpResponse.json({ buckets: [], interval: "Week" });
      }),
      http.get(`${analytics}/renewals`, ({ request }) => {
        expect(new URL(request.url).searchParams.has("Interval")).toBe(false);
        return HttpResponse.json({
          awaitingReconciliationRenewals: 0,
          failedPaymentAttempts: 0,
          failedRenewals: 0,
          pendingRenewals: 0,
          successRate: 0,
          successfulRenewals: 0,
        });
      }),
    );

    await expect(
      client().adminSubscriptionAnalytics.timeline({
        from: "2024-02-01",
        interval: "Week",
        to: "2024-02-29",
      }),
    ).resolves.toEqual({ buckets: [], interval: "Week" });
    await expect(
      client().adminSubscriptionAnalytics.renewals({
        from: "2024-02-01",
        to: "2024-02-29",
      }),
    ).resolves.toMatchObject({ successRate: 0 });
  });

  it("omits unset filters on the plan and status breakdowns", async () => {
    server.use(
      http.get(`${analytics}/plans`, ({ request }) => {
        expect(new URL(request.url).search).toBe("");
        return HttpResponse.json({ plans: [] });
      }),
      http.get(`${analytics}/statuses`, ({ request }) => {
        expect(paramsOf(request)).toEqual({ OwnerType: "Stakeholder" });
        return HttpResponse.json({ statuses: [] });
      }),
    );
    await expect(
      client().adminSubscriptionAnalytics.plans({}),
    ).resolves.toEqual({ plans: [] });
    await expect(
      client().adminSubscriptionAnalytics.statuses({
        ownerType: "Stakeholder",
      }),
    ).resolves.toEqual({ statuses: [] });
  });

  it("forwards the abort signal to the transport", async () => {
    server.use(http.get(`${analytics}/summary`, () => HttpResponse.json({})));
    const controller = new AbortController();
    controller.abort();
    await expect(
      client().adminSubscriptionAnalytics.summary(
        {},
        { signal: controller.signal },
      ),
    ).rejects.toBeDefined();
  });

  it("normalizes unauthorized, forbidden and validation responses", async () => {
    const problem = (status: number, body: Record<string, unknown> = {}) =>
      HttpResponse.json(
        { status, title: "Problem", ...body },
        {
          status,
          headers: { "Content-Type": "application/problem+json" },
        },
      );
    server.use(
      http.get(`${analytics}/summary`, () => problem(403)),
      http.get(`${analytics}/plans`, () => problem(401)),
      http.get(`${analytics}/timeline`, () =>
        problem(400, {
          errors: {
            "": [
              "The inclusive reporting range must be valid, ordered, and no longer than 366 days.",
            ],
          },
        }),
      ),
    );
    await expect(
      client().adminSubscriptionAnalytics.summary({}),
    ).rejects.toMatchObject({ kind: "forbidden", status: 403 });
    await expect(
      client().adminSubscriptionAnalytics.plans({}),
    ).rejects.toMatchObject({ status: 401 });
    const failure = await client()
      .adminSubscriptionAnalytics.timeline({ interval: "Day" })
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).kind).toBe("validation");
  });
});

describe("admin subscription analytics drill-down operations", () => {
  it("declares the two GET drill-downs", () => {
    expect(adminSubscriptionAnalyticsDrillDownOperations).toEqual({
      renewalRecords: {
        method: "GET",
        path: "/api/v1/admin/subscriptions/analytics/renewal-records",
      },
      subscriptions: {
        method: "GET",
        path: "/api/v1/admin/subscriptions/analytics/subscriptions",
      },
    });
  });

  it("sends the metric, status, cursor and limit with the report filters", async () => {
    const page = {
      from: "2024-02-01",
      items: [],
      metric: "Status",
      nextCursor: "next",
      snapshotAtUtc: "2024-02-29T23:59:59.9999999+00:00",
      status: "Expired",
      to: "2024-02-29",
      totalCount: 12,
    };
    server.use(
      http.get(`${analytics}/subscriptions`, ({ request }) => {
        expect(paramsOf(request)).toEqual({
          ...expectedParams,
          Cursor: "abc=",
          Limit: "5",
          Metric: "Status",
          Status: "Expired",
        });
        return HttpResponse.json(page);
      }),
    );

    await expect(
      client().adminSubscriptionAnalytics.subscriptions({
        ...filters,
        cursor: "abc=",
        limit: 5,
        metric: "Status",
        status: "Expired",
      }),
    ).resolves.toEqual(page);
  });

  it("sends only the outcome and set filters for renewal records", async () => {
    server.use(
      http.get(`${analytics}/renewal-records`, ({ request }) => {
        expect(paramsOf(request)).toEqual({
          From: "2024-02-01",
          Outcome: "Failed",
          To: "2024-02-29",
        });
        return HttpResponse.json({
          items: [],
          nextCursor: null,
          totalCount: 0,
        });
      }),
    );

    await expect(
      client().adminSubscriptionAnalytics.renewalRecords({
        from: "2024-02-01",
        outcome: "Failed",
        to: "2024-02-29",
      }),
    ).resolves.toMatchObject({ totalCount: 0 });
  });

  it("normalizes a forbidden drill-down", async () => {
    server.use(
      http.get(`${analytics}/subscriptions`, () =>
        HttpResponse.json({ status: 403, title: "Forbidden" }, { status: 403 }),
      ),
    );

    const failure = await client()
      .adminSubscriptionAnalytics.subscriptions({ metric: "Active" })
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).kind).toBe("forbidden");
  });
});

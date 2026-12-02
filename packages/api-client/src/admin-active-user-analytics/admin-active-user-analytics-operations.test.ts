import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import { ApiError } from "../client";

const base = "http://api.test";
const server = setupServer();
const client = () => createApiClient({ baseUrl: base });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("admin active-user analytics operations", () => {
  it("serializes inclusive DateOnly bounds without an unsupported interval", async () => {
    const response = {
      dailyActiveUsers: 1,
      dailyToMonthlyPercentage: 25,
      from: "2024-02-29",
      monthlyActiveUsers: 4,
      reportingTimezone: "UTC",
      timeline: [{ count: 1, date: "2024-02-29" }],
      to: "2024-02-29",
      weeklyActiveUsers: 2,
    };
    server.use(
      http.get(`${base}/api/v1/admin/analytics/active-users`, ({ request }) => {
        expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
          From: "2024-02-29",
          To: "2024-02-29",
        });
        expect(new URL(request.url).searchParams.has("Interval")).toBe(false);
        return HttpResponse.json(response);
      }),
    );

    await expect(
      client().adminActiveUserAnalytics.analytics({
        from: "2024-02-29",
        to: "2024-02-29",
      }),
    ).resolves.toEqual(response);
  });

  it("serializes the selected day and page independently", async () => {
    const response = {
      items: [],
      page: 2,
      pageSize: 20,
      totalCount: 21,
      totalPages: 2,
    };
    server.use(
      http.get(`${base}/api/v1/admin/users/active`, ({ request }) => {
        expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
          Date: "2026-11-20",
          Page: "2",
          PageSize: "20",
        });
        return HttpResponse.json(response);
      }),
    );

    await expect(
      client().adminActiveUserAnalytics.users({
        date: "2026-11-20",
        page: 2,
        pageSize: 20,
      }),
    ).resolves.toEqual(response);
  });

  it("forwards cancellation and normalizes authorization failures", async () => {
    server.use(
      http.get(`${base}/api/v1/admin/analytics/active-users`, () =>
        HttpResponse.json(
          { detail: "Denied", status: 403, title: "Forbidden" },
          { status: 403 },
        ),
      ),
    );
    const controller = new AbortController();
    const error = await client()
      .adminActiveUserAnalytics.analytics({}, { signal: controller.signal })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(403);
  });
});

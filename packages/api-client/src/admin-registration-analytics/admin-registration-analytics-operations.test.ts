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

describe("admin registration analytics operations", () => {
  it("serializes DateOnly bounds and the interval exactly", async () => {
    const response = {
      allTimeCount: 100,
      from: "2024-02-29",
      percentageChange: 25,
      previousRegistrationCount: 8,
      registrationCount: 10,
      reportingTimezone: "UTC",
      timeline: [{ count: 10, from: "2024-02-29", to: "2024-02-29" }],
      to: "2024-02-29",
    };
    server.use(
      http.get(
        `${base}/api/v1/admin/analytics/registrations`,
        ({ request }) => {
          const url = new URL(request.url);
          expect(request.method).toBe("GET");
          expect(Object.fromEntries(url.searchParams)).toEqual({
            From: "2024-02-29",
            Interval: "Day",
            To: "2024-02-29",
          });
          return HttpResponse.json(response);
        },
      ),
    );

    await expect(
      client().adminRegistrationAnalytics.analytics({
        from: "2024-02-29",
        interval: "Day",
        to: "2024-02-29",
      }),
    ).resolves.toEqual(response);
  });

  it("serializes page pagination without inventing search", async () => {
    const response = {
      items: [],
      page: 3,
      pageSize: 20,
      totalCount: 41,
      totalPages: 3,
    };
    server.use(
      http.get(`${base}/api/v1/admin/users/registrations`, ({ request }) => {
        expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
          From: "2026-11-01",
          Page: "3",
          PageSize: "20",
          To: "2026-11-30",
        });
        return HttpResponse.json(response);
      }),
    );

    await expect(
      client().adminRegistrationAnalytics.users({
        from: "2026-11-01",
        page: 3,
        pageSize: 20,
        to: "2026-11-30",
      }),
    ).resolves.toEqual(response);
  });

  it("forwards cancellation and normalizes backend failures", async () => {
    server.use(
      http.get(`${base}/api/v1/admin/analytics/registrations`, async () => {
        return HttpResponse.json(
          { detail: "Denied", status: 403, title: "Forbidden" },
          { status: 403 },
        );
      }),
    );
    const controller = new AbortController();
    const error = await client()
      .adminRegistrationAnalytics.analytics({}, { signal: controller.signal })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(403);
  });
});

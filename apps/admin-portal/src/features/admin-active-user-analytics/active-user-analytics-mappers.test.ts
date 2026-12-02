import { ApiError } from "@template/api-client";
import { describe, expect, it } from "vitest";
import {
  mapActiveUserMetrics,
  mapActiveUsers,
  mapActiveUserTrend,
} from "./active-user-analytics-mappers";

const analytics = {
  dailyActiveUsers: 0,
  dailyToMonthlyPercentage: 0,
  from: "2024-02-29",
  monthlyActiveUsers: 0,
  reportingTimezone: "UTC",
  timeline: [{ count: 0, date: "2024-02-29" }],
  to: "2024-02-29",
  weeklyActiveUsers: 0,
};

describe("active-user analytics mappers", () => {
  it("keeps genuine zero metrics and marks the absent comparison explicitly", () => {
    const result = mapActiveUserMetrics(analytics, false, null);
    expect(result.dau).toMatchObject({ state: "ready", value: "0" });
    expect(result.dau).toMatchObject({
      context: expect.stringContaining(
        "Previous-day comparison is not reported",
      ),
    });
    expect(result.stickiness).toMatchObject({ state: "ready", value: "0%" });
  });

  it("uses backend UTC dates, including leap day, for chart selection", () => {
    const result = mapActiveUserTrend(analytics, false, null);
    expect(result.days).toEqual([{ date: "2024-02-29", label: "29 Feb" }]);
    expect(result.trend).toMatchObject({ state: "ready" });
  });

  it("maps last activity separately from last login and links by app user id", () => {
    const result = mapActiveUsers(
      {
        items: [
          {
            activityCount: 2,
            appUserId: "app-user/1",
            avatarUrl: null,
            email: "user@example.test",
            firstActivityAtUtc: "2026-11-20T08:00:00Z",
            fullName: "Example User",
            lastActivityAtUtc: "2026-11-20T09:00:00Z",
            lastLoginAtUtc: null,
            stakeholderId: "stakeholder-1",
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 1,
        totalPages: 1,
      },
      false,
      null,
    );
    expect(result).toMatchObject({
      rows: [
        {
          detailHref: "/users/app-user%2F1",
          id: "app-user/1",
          lastActivityAtUtc: "2026-11-20T09:00:00Z",
          lastLoginAtUtc: null,
        },
      ],
      state: "ready",
    });
  });

  it("keeps analytics independent from a selected-list 403", () => {
    const result = mapActiveUsers(
      undefined,
      false,
      new ApiError({
        correlationId: "request-1",
        kind: "forbidden",
        safeMessage: "Forbidden",
        status: 403,
      }),
    );
    expect(result).toEqual({
      permission: "users.analytics.read",
      requestDetails: {
        path: "/api/v1/admin/users/active",
        requestId: "request-1",
      },
      state: "forbidden",
    });
  });
});

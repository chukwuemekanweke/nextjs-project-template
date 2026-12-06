import { ApiError } from "@template/api-client";
import { describe, expect, it } from "vitest";
import {
  mapRegisteredUsers,
  mapRegistrationMetrics,
  mapRegistrationTrend,
} from "./registration-analytics-mappers";

const analytics = {
  allTimeCount: 100,
  from: "2024-02-29",
  percentageChange: null,
  previousRegistrationCount: 0,
  registrationCount: 0,
  reportingTimezone: "UTC",
  timeline: [{ count: 0, from: "2024-02-29", to: "2024-02-29" }],
  to: "2024-02-29",
};

describe("registration analytics mappers", () => {
  it("keeps genuine zero distinct from missing metrics and undefined growth", () => {
    const metrics = mapRegistrationMetrics(analytics, false, null);
    expect(metrics.total).toMatchObject({ state: "ready", value: "100" });
    expect(metrics.period).toMatchObject({ state: "ready", value: "0" });
    expect(metrics.period).not.toHaveProperty("delta");
    expect(metrics.today.state).toBe("unavailable");
  });

  it("uses backend bucket bounds for chart selection, including leap day", () => {
    const result = mapRegistrationTrend(analytics, false, null);
    expect(result.periods).toEqual([
      {
        label: "2024-02-29",
        range: { end: "2024-02-29", start: "2024-02-29" },
      },
    ]);
    expect(result.trend).toMatchObject({ state: "ready" });
  });

  it("maps the backend app user identifier and null last login", () => {
    const result = mapRegisteredUsers(
      {
        items: [
          {
            appUserId: "app-user-1",
            avatarUrl: null,
            email: "user@example.test",
            fullName: "Example User",
            lastLoginAtUtc: null,
            signUpTimestamp: "2026-11-01T00:00:00Z",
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
      rows: [{ id: "app-user-1", lastLoginAtUtc: null }],
      state: "ready",
    });
  });

  it("preserves aggregate availability while representing a list 403", () => {
    const result = mapRegisteredUsers(
      undefined,
      false,
      new ApiError({
        correlationId: "req-1",
        kind: "forbidden",
        safeMessage: "Forbidden",
        status: 403,
      }),
    );
    expect(result).toEqual({
      permission: "users.analytics.read",
      requestDetails: {
        path: "/api/v1/admin/users/registrations",
        requestId: "req-1",
      },
      state: "forbidden",
    });
  });
});

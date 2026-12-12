import type { AdminActiveUserAnalyticsClient } from "@template/api-client/admin-active-user-analytics";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { activeUserAnalyticsKeys } from "./admin-active-user-analytics.keys";
import {
  activeUserAnalyticsQueryOptions,
  activeUsersQueryOptions,
} from "./admin-active-user-analytics.queries";

function client(): AdminActiveUserAnalyticsClient {
  return {
    analytics: vi.fn().mockResolvedValue({
      dailyActiveUsers: 0,
      dailyToMonthlyPercentage: 0,
      from: "2026-11-01",
      monthlyActiveUsers: 0,
      reportingTimezone: "UTC",
      timeline: [],
      to: "2026-11-30",
      weeklyActiveUsers: 0,
    }),
    users: vi.fn().mockResolvedValue({
      items: [],
      nextCursor: null,
    }),
  };
}

describe("admin active-user analytics queries", () => {
  it("isolates metric ranges from selected-day list pagination", () => {
    expect(
      activeUserAnalyticsKeys.analytics({
        from: "2026-11-01",
        to: "2026-11-30",
      }),
    ).not.toEqual(
      activeUserAnalyticsKeys.analytics({
        from: "2026-11-02",
        to: "2026-11-30",
      }),
    );
    expect(
      activeUserAnalyticsKeys.users({ date: "2026-11-30", limit: 20 }),
    ).not.toEqual(
      activeUserAnalyticsKeys.users({
        cursor: "opaque-2",
        date: "2026-11-29",
        limit: 20,
      }),
    );
  });

  it("forwards React Query abort signals to both operations", async () => {
    const api = client();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const analyticsQuery = { from: "2026-11-01", to: "2026-11-30" };
    const usersQuery = { date: "2026-11-30", limit: 20 };

    await queryClient.fetchQuery(
      activeUserAnalyticsQueryOptions(api, analyticsQuery),
    );
    await queryClient.fetchQuery(activeUsersQueryOptions(api, usersQuery));

    expect(api.analytics).toHaveBeenCalledWith(analyticsQuery, {
      signal: expect.any(AbortSignal),
    });
    expect(api.users).toHaveBeenCalledWith(usersQuery, {
      signal: expect.any(AbortSignal),
    });
  });
});

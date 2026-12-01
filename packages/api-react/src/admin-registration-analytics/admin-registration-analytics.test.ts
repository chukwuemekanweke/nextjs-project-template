import type { AdminRegistrationAnalyticsClient } from "@template/api-client/admin-registration-analytics";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { registrationAnalyticsKeys } from "./admin-registration-analytics.keys";
import {
  registeredUsersQueryOptions,
  registrationAnalyticsQueryOptions,
} from "./admin-registration-analytics.queries";

const analyticsResponse = {
  allTimeCount: 10,
  from: "2026-11-01",
  percentageChange: null,
  previousRegistrationCount: 0,
  registrationCount: 1,
  reportingTimezone: "UTC",
  timeline: [],
  to: "2026-11-30",
};

function client(): AdminRegistrationAnalyticsClient {
  return {
    analytics: vi.fn().mockResolvedValue(analyticsResponse),
    users: vi.fn().mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      totalCount: 0,
      totalPages: 0,
    }),
  };
}

describe("admin registration analytics queries", () => {
  it("isolates ranges and intervals in analytics keys", () => {
    expect(
      registrationAnalyticsKeys.analytics({
        from: "2026-11-01",
        interval: "Day",
        to: "2026-11-30",
      }),
    ).not.toEqual(
      registrationAnalyticsKeys.analytics({
        from: "2026-11-01",
        interval: "Week",
        to: "2026-11-30",
      }),
    );
  });

  it("isolates selected periods and pagination in user keys", () => {
    expect(
      registrationAnalyticsKeys.users({
        from: "2026-11-01",
        page: 1,
        to: "2026-11-07",
      }),
    ).not.toEqual(
      registrationAnalyticsKeys.users({
        from: "2026-11-08",
        page: 2,
        to: "2026-11-14",
      }),
    );
  });

  it("forwards React Query abort signals to both operations", async () => {
    const api = client();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const analyticsQuery = { from: "2026-11-01", interval: "Day" as const };
    const usersQuery = { from: "2026-11-01", page: 1 };

    await queryClient.fetchQuery(
      registrationAnalyticsQueryOptions(api, analyticsQuery),
    );
    await queryClient.fetchQuery(registeredUsersQueryOptions(api, usersQuery));

    expect(api.analytics).toHaveBeenCalledWith(analyticsQuery, {
      signal: expect.any(AbortSignal),
    });
    expect(api.users).toHaveBeenCalledWith(usersQuery, {
      signal: expect.any(AbortSignal),
    });
  });
});

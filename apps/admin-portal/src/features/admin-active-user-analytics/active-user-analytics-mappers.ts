import { isApiError } from "@template/api-client";
import type {
  ActiveUserAnalyticsResponse,
  ActiveUserListPage,
} from "@template/api-client/admin-active-user-analytics";
import {
  countMetric,
  forbiddenDetailsFromError,
  type AdminChartData,
  type AdminListState,
  type AdminMetric,
} from "@/components/admin-patterns";
import type {
  ActiveUserAnalyticsModel,
  ActiveUserDay,
  ActiveUserRow,
} from "./active-user-analytics-model";

export function mapActiveUserMetrics(
  response: ActiveUserAnalyticsResponse | undefined,
  pending: boolean,
  error: unknown,
): ActiveUserAnalyticsModel["metrics"] {
  if (pending) return metricSet({ state: "loading" });
  if (error || !response) {
    return metricSet({
      message: "Active-user totals could not be loaded.",
      state: "error",
    });
  }

  const dau = countMetric(response.dailyActiveUsers);
  return {
    dau:
      dau.state === "ready"
        ? {
            ...dau,
            context: `As of ${response.to} (UTC). Previous-day comparison is not reported by the API.`,
          }
        : dau,
    mau: countMetric(response.monthlyActiveUsers),
    stickiness: percentageMetric(response.dailyToMonthlyPercentage),
    wau: countMetric(response.weeklyActiveUsers),
  };
}

export function mapActiveUserTrend(
  response: ActiveUserAnalyticsResponse | undefined,
  pending: boolean,
  error: unknown,
): Readonly<{ days: readonly ActiveUserDay[]; trend: AdminChartData }> {
  if (pending) return { days: [], trend: { state: "loading" } };
  if (error || !response) {
    return {
      days: [],
      trend: {
        message: "Active-user history could not be loaded.",
        state: "error",
      },
    };
  }
  if (response.timeline.length === 0) {
    return {
      days: [],
      trend: {
        message: "No active-user periods were reported for this range.",
        state: "empty",
      },
    };
  }
  const days = response.timeline.map((item) => ({
    date: item.date,
    label: dayLabel(item.date),
  }));
  return {
    days,
    trend: {
      categories: days.map((day) => day.label),
      series: [
        {
          label: "Active users",
          series: 1,
          values: response.timeline.map((item) => item.count),
        },
      ],
      state: "ready",
      summary: `Daily active users from ${response.from} through ${response.to} (${response.reportingTimezone}).`,
    },
  };
}

export function mapActiveUsers(
  response: ActiveUserListPage | undefined,
  pending: boolean,
  error: unknown,
): AdminListState<ActiveUserRow> {
  if (pending) return { state: "loading" };
  const forbidden = forbiddenDetailsFromError(error, {
    path: "/api/v1/admin/users/active",
  });
  if (forbidden) {
    return {
      permission: "users.analytics.read",
      requestDetails: forbidden,
      state: "forbidden",
    };
  }
  if (error || !response) {
    return {
      message: isApiError(error)
        ? error.safeMessage
        : "Active users could not be loaded.",
      state: "error",
    };
  }
  return {
    page: response.page,
    pageSize: response.pageSize,
    rows: response.items.map((user) => ({
      activityCount: user.activityCount,
      avatarUrl: user.avatarUrl,
      detailHref: `/users/${encodeURIComponent(user.appUserId)}`,
      email: user.email,
      firstActivityAtUtc: user.firstActivityAtUtc,
      fullName: user.fullName,
      id: user.appUserId,
      lastActivityAtUtc: user.lastActivityAtUtc,
      lastLoginAtUtc: user.lastLoginAtUtc,
    })),
    state: "ready",
    totalItems: response.totalCount,
    totalPages: response.totalPages,
  };
}

function metricSet(metric: AdminMetric): ActiveUserAnalyticsModel["metrics"] {
  return { dau: metric, mau: metric, stickiness: metric, wau: metric };
}

function percentageMetric(value: number): AdminMetric {
  return Number.isFinite(value) && value >= 0
    ? {
        context: "DAU / MAU",
        state: "ready",
        value: `${value.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`,
      }
    : { reason: "Not reported by the backend.", state: "unavailable" };
}

function dayLabel(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

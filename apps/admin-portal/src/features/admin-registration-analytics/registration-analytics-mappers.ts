import { isApiError } from "@template/api-client";
import type {
  RegisteredUserPage,
  RegistrationAnalyticsResponse,
} from "@template/api-client/admin-registration-analytics";
import {
  countMetric,
  forbiddenDetailsFromError,
  type AdminChartData,
  type AdminListState,
  type AdminMetric,
} from "@/components/admin-patterns";
import type {
  RegistrationAnalyticsModel,
  RegistrationPeriod,
  RegistrationUser,
} from "./registration-analytics-model";

const NOT_REPORTED = "This figure is not available yet.";

export function mapRegistrationMetrics(
  response: RegistrationAnalyticsResponse | undefined,
  pending: boolean,
  error: unknown,
): RegistrationAnalyticsModel["metrics"] {
  if (pending) {
    return metricSet({ state: "loading" });
  }
  if (error || !response) {
    return metricSet({
      message: "Registration totals could not be loaded.",
      state: "error",
    });
  }

  const period = countMetric(response.registrationCount);
  const change = response.percentageChange;
  const periodMetric: AdminMetric =
    period.state === "ready"
      ? {
          ...period,
          context:
            change === null
              ? `${response.previousRegistrationCount.toLocaleString("en-GB")} in the previous period`
              : `vs ${response.previousRegistrationCount.toLocaleString("en-GB")} in the previous period`,
          ...(change === null
            ? {}
            : {
                delta: {
                  label: `${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change).toLocaleString("en-GB", { maximumFractionDigits: 1 })}%`,
                  trend:
                    change > 0
                      ? ("up" as const)
                      : change < 0
                        ? ("down" as const)
                        : ("neutral" as const),
                },
              }),
        }
      : period;

  return {
    month: { reason: NOT_REPORTED, state: "unavailable" },
    period: periodMetric,
    today: { reason: NOT_REPORTED, state: "unavailable" },
    total: countMetric(response.allTimeCount),
    week: { reason: NOT_REPORTED, state: "unavailable" },
  };
}

function metricSet(metric: AdminMetric): RegistrationAnalyticsModel["metrics"] {
  return {
    month: metric,
    period: metric,
    today: metric,
    total: metric,
    week: metric,
  };
}

export function mapRegistrationTrend(
  response: RegistrationAnalyticsResponse | undefined,
  pending: boolean,
  error: unknown,
): Readonly<{ periods: readonly RegistrationPeriod[]; trend: AdminChartData }> {
  if (pending) return { periods: [], trend: { state: "loading" } };
  if (error || !response) {
    return {
      periods: [],
      trend: {
        message: "Registration history could not be loaded.",
        state: "error",
      },
    };
  }
  if (response.timeline.length === 0) {
    return {
      periods: [],
      trend: {
        message: "No registrations were reported for this period.",
        state: "empty",
      },
    };
  }

  const periods = response.timeline.map((item) => ({
    label: timelineLabel(item.from, item.to),
    range: { end: item.to, start: item.from },
  }));
  return {
    periods,
    trend: {
      categories: periods.map((period) => period.label),
      series: [
        {
          label: "Registrations",
          series: 1,
          values: response.timeline.map((item) => item.count),
        },
      ],
      state: "ready",
      summary: `${response.registrationCount.toLocaleString("en-US")} registrations were reported from ${response.from} through ${response.to} (${response.reportingTimezone}).`,
    },
  };
}

function timelineLabel(from: string, to: string): string {
  return from === to ? from : `${from} – ${to}`;
}

export function mapRegisteredUsers(
  response: RegisteredUserPage | undefined,
  pending: boolean,
  error: unknown,
): AdminListState<RegistrationUser> {
  if (pending) return { state: "loading" };
  const forbidden = forbiddenDetailsFromError(error, {
    path: "/api/v1/admin/users/registrations",
  });
  if (forbidden) {
    return {
      permission: "user-analytics.read",
      requestDetails: forbidden,
      state: "forbidden",
    };
  }
  if (error || !response) {
    return {
      message: isApiError(error)
        ? error.safeMessage
        : "Registered users could not be loaded.",
      state: "error",
    };
  }
  return {
    page: response.page,
    pageSize: response.pageSize,
    rows: response.items.map((user) => ({
      avatarUrl: user.avatarUrl,
      email: user.email,
      fullName: user.fullName,
      id: user.appUserId,
      lastLoginAtUtc: user.lastLoginAtUtc,
      signedUpAtUtc: user.signUpTimestamp,
    })),
    state: "ready",
    totalItems: response.totalCount,
    totalPages: response.totalPages,
  };
}

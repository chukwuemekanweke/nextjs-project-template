"use client";

import { isApiError } from "@template/api-client";
import { useActiveUserAnalytics } from "@template/api-react/admin-active-user-analytics";
import { useAdminKycSummary } from "@template/api-react/admin-kyc";
import {
  usePaymentAnalyticsSummary,
  usePaymentAnalyticsTimeline,
} from "@template/api-react/admin-payment-analytics";
import { useAdminPaymentProviders } from "@template/api-react/admin-payments";
import { useRegistrationAnalytics } from "@template/api-react/admin-registration-analytics";
import { useSubscriptionAnalyticsSummary } from "@template/api-react/admin-subscription-analytics";
import { useCurrencies } from "@template/api-react/reference-data";
import { useCurrentPermissions } from "@template/api-react/authentication";
import { useEffect, useMemo, useState } from "react";
import {
  compactMoneyMetric,
  countMetric,
  formatUtcRange,
  resolveUtcRange,
  type AdminChartData,
  type AdminMetric,
  type AdminRangePreset,
  type AdminSummaryData,
} from "@/components/admin-patterns";
import { AdminDashboard } from "./admin-dashboard";
import type { AdminDashboardData } from "./admin-dashboard-data";

const count = new Intl.NumberFormat("en-US");

type QueryState<T> = Readonly<{
  data?: T;
  error: unknown;
  isPending: boolean;
}>;

function failedState(
  query: QueryState<unknown>,
  fallback: string,
):
  | { state: "loading" }
  | { state: "unavailable"; reason: string }
  | { state: "error"; message: string }
  | null {
  if (query.isPending) return { state: "loading" };
  if (isApiError(query.error) && query.error.kind === "forbidden") {
    return {
      reason: "You do not have permission to view this panel.",
      state: "unavailable",
    };
  }
  if (!query.error && query.data !== undefined) return null;
  return { message: fallback, state: "error" };
}

function metricFailure(
  query: QueryState<unknown>,
  fallback: string,
): AdminMetric | null {
  return failedState(query, fallback);
}

function chartFailure(
  query: QueryState<unknown>,
  fallback: string,
): AdminChartData | null {
  return failedState(query, fallback);
}

function summaryFailure(
  query: QueryState<unknown>,
  fallback: string,
): AdminSummaryData | null {
  return failedState(query, fallback);
}

function percent(value: number | string): string {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? `${parsed.toFixed(1)}%` : "Not available";
}

export function AdminDashboardLive() {
  const [preset, setPreset] = useState<AdminRangePreset>("30d");
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const nextUtcDay = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
    );
    const timeout = window.setTimeout(
      () => setNow(new Date()),
      Math.max(1, nextUtcDay - Date.now() + 25),
    );
    return () => window.clearTimeout(timeout);
  }, [now]);
  const range = useMemo(() => resolveUtcRange(preset, now), [now, preset]);
  const interval = preset === "90d" ? "Week" : "Day";
  const base = { from: range.start, to: range.end };

  const registrations = useRegistrationAnalytics({ ...base, interval });
  const activeUsers = useActiveUserAnalytics(base);
  const paymentSummary = usePaymentAnalyticsSummary(base);
  const paymentTimeline = usePaymentAnalyticsTimeline({ ...base, interval });
  const subscriptionSummary = useSubscriptionAnalyticsSummary(base);
  const kyc = useAdminKycSummary({});
  const providers = useAdminPaymentProviders();
  const currencies = useCurrencies();
  const permissions = useCurrentPermissions({ enabled: false });
  const grants =
    permissions.data?.isAdminPortalEligible === true
      ? permissions.data.permissions
      : undefined;

  const data = useMemo<AdminDashboardData>(() => {
    const denied = (permission: string) =>
      grants !== undefined && !grants.includes(permission);
    const decimalPlaces = new Map(
      (currencies.data ?? []).map((currency) => [
        currency.currencyId,
        currency.decimalPlaces,
      ]),
    );
    const permissionFailure = {
      reason: "You do not have permission to view this panel.",
      state: "unavailable" as const,
    };
    const registrationFailure = denied("users.analytics.read")
      ? permissionFailure
      : metricFailure(
          registrations,
          "Registration totals could not be loaded.",
        );
    const activeFailure = denied("users.analytics.read")
      ? permissionFailure
      : metricFailure(activeUsers, "Active-user metrics could not be loaded.");
    const paymentFailure = denied("payments.analytics.read")
      ? permissionFailure
      : metricFailure(paymentSummary, "Payment volume could not be loaded.");
    const subscriptionFailure = denied("subscriptions.analytics.read")
      ? permissionFailure
      : metricFailure(
          subscriptionSummary,
          "Recurring revenue could not be loaded.",
        );
    const precision = (currencyId: string) =>
      currencies.isError ? null : (decimalPlaces.get(currencyId) ?? null);
    const paymentCurrencies = paymentSummary.data?.currencies ?? [];
    const subscriptionRevenues = subscriptionSummary.data?.revenues ?? [];

    const paymentBuckets = new Map<
      string,
      { successful: number; unsuccessful: number }
    >();
    for (const bucket of paymentTimeline.data?.buckets ?? []) {
      const current = paymentBuckets.get(bucket.periodStart) ?? {
        successful: 0,
        unsuccessful: 0,
      };
      current.successful += bucket.successfulCount;
      current.unsuccessful += bucket.unsuccessfulCount;
      paymentBuckets.set(bucket.periodStart, current);
    }

    const registrationChartFailure = denied("users.analytics.read")
      ? permissionFailure
      : chartFailure(
          registrations,
          "Registration activity could not be loaded.",
        );
    const paymentChartFailure = denied("payments.analytics.read")
      ? permissionFailure
      : chartFailure(paymentTimeline, "Payment activity could not be loaded.");
    const kycFailure = denied("kyc.read")
      ? permissionFailure
      : summaryFailure(kyc, "KYC queue could not be loaded.");
    const providerFailure = denied("payments.read")
      ? permissionFailure
      : summaryFailure(providers, "Payment providers could not be loaded.");
    const subscriptionAttentionFailure = denied("subscriptions.analytics.read")
      ? permissionFailure
      : summaryFailure(
          subscriptionSummary,
          "Subscription attention metrics could not be loaded.",
        );

    return {
      kpis: {
        dailyActiveUsers: activeFailure ?? {
          context: `DAU/MAU ${percent(activeUsers.data!.dailyToMonthlyPercentage)}`,
          state: "ready",
          value: count.format(activeUsers.data!.dailyActiveUsers),
        },
        paymentVolume:
          paymentFailure ??
          (paymentCurrencies.length > 0
            ? {
                context: `${percent(paymentSummary.data!.successRate)} success rate`,
                state: "ready",
                value: "",
                values: paymentCurrencies.map((currency) => {
                  const metric = compactMoneyMetric(
                    currency.successfulVolume,
                    currency.currencyCode,
                    precision(currency.currencyId),
                  );
                  return {
                    exactValue:
                      metric.state === "ready" ? metric.exactValue : undefined,
                    key: currency.currencyCode,
                    value:
                      metric.state === "ready" ? metric.value : "Not available",
                  };
                }),
              }
            : {
                reason: "No payment volume was reported for this period.",
                state: "unavailable",
              }),
        recurringRevenue:
          subscriptionFailure ??
          (subscriptionRevenues.length > 0
            ? {
                context: `${count.format(subscriptionSummary.data!.activeSubscriptions)} active subscriptions`,
                state: "ready",
                value: "",
                values: subscriptionRevenues.map((revenue) => {
                  const metric = compactMoneyMetric(
                    revenue.mrr,
                    revenue.currencyCode,
                    precision(revenue.currencyId),
                  );
                  return {
                    exactValue:
                      metric.state === "ready" ? metric.exactValue : undefined,
                    key: revenue.currencyCode,
                    value:
                      metric.state === "ready" ? metric.value : "Not available",
                  };
                }),
              }
            : {
                reason: "No recurring revenue was reported for this period.",
                state: "unavailable",
              }),
        totalUsers: registrationFailure ?? {
          ...countMetric(registrations.data!.allTimeCount),
          context: `${count.format(registrations.data!.registrationCount)} new in the period`,
        },
      },
      kycQueue: kycFailure ?? {
        rows: [
          {
            id: "pending",
            label: "Pending",
            value: count.format(kyc.data!.pendingCount),
          },
          {
            id: "progress",
            label: "In progress",
            value: count.format(kyc.data!.inProgressCount),
          },
          {
            id: "rejected",
            label: "Rejected (7d)",
            tone: "danger",
            value: count.format(kyc.data!.rejectedLastSevenDaysCount),
          },
        ],
        state: "ready",
      },
      paymentProviders: providerFailure ?? {
        rows: providers.data!.map((provider) => ({
          display: "badge" as const,
          id: provider.id,
          label: provider.providerName,
          tone: provider.isActive ? ("success" as const) : ("neutral" as const),
          value: provider.isActive ? "Active" : "Inactive",
        })),
        state: "ready",
      },
      payments:
        paymentChartFailure ??
        (paymentBuckets.size === 0
          ? {
              message: "No payments were reported in this period.",
              state: "empty",
            }
          : {
              categories: [...paymentBuckets.keys()],
              series: [
                {
                  label: "Successful",
                  series: 1,
                  values: [...paymentBuckets.values()].map(
                    (item) => item.successful,
                  ),
                },
                {
                  label: "Unsuccessful",
                  series: 2,
                  values: [...paymentBuckets.values()].map(
                    (item) => item.unsuccessful,
                  ),
                },
              ],
              state: "ready",
              summary: `Successful and unsuccessful payment counts, ${formatUtcRange(range)}.`,
            }),
      period: { preset, range },
      registrations:
        registrationChartFailure ??
        (registrations.data!.timeline.length === 0
          ? {
              message: "No registrations were reported in this period.",
              state: "empty",
            }
          : {
              categories: registrations.data!.timeline.map((item) => item.from),
              series: [
                {
                  label: "Registrations",
                  series: 1,
                  values: registrations.data!.timeline.map(
                    (item) => item.count,
                  ),
                },
              ],
              state: "ready",
              summary: `New registrations, ${formatUtcRange(range)}.`,
            }),
      subscriptionsNeedingAttention: subscriptionAttentionFailure ?? {
        rows: [
          {
            id: "past-due",
            label: "Past due",
            tone: "danger",
            value: count.format(subscriptionSummary.data!.pastDueSubscriptions),
          },
          {
            id: "cancelling",
            label: "Cancel at period end",
            value: count.format(
              subscriptionSummary.data!.cancelAtPeriodEndSubscriptions,
            ),
          },
          {
            id: "failed",
            label: `Failed renewals (${preset})`,
            value: count.format(subscriptionSummary.data!.failedRenewals),
          },
        ],
        state: "ready",
      },
    };
  }, [
    activeUsers,
    currencies.data,
    currencies.isError,
    grants,
    kyc,
    paymentSummary,
    paymentTimeline,
    preset,
    providers,
    range,
    registrations,
    subscriptionSummary,
  ]);

  return (
    <AdminDashboard
      data={data}
      links={{
        ...(grants?.includes("users.analytics.read")
          ? { registrations: "/analytics/registrations" }
          : {}),
        ...(grants?.includes("kyc.read") ? { kyc: "/kyc" } : {}),
        ...(grants?.includes("subscriptions.read")
          ? { subscriptions: "/subscriptions" }
          : grants?.includes("subscriptions.analytics.read")
            ? { subscriptions: "/analytics/subscriptions" }
            : {}),
        ...(grants?.includes("payments.read")
          ? { providers: "/providers" }
          : {}),
      }}
      onPeriodChange={setPreset}
      onRetry={() => {
        for (const query of [
          registrations,
          activeUsers,
          paymentSummary,
          paymentTimeline,
          subscriptionSummary,
          kyc,
          providers,
          currencies,
        ]) {
          if (
            query.isError &&
            !(isApiError(query.error) && query.error.kind === "forbidden")
          ) {
            void query.refetch();
          }
        }
      }}
    />
  );
}

import {
  compactMoneyMetric,
  formatUtcRange,
  type AdminRangePreset,
  type AdminSummaryRow,
} from "@/components/admin-patterns";
import {
  demoBuckets,
  demoDailyValue,
  demoDays,
  demoRange,
  sumDays,
} from "@/features/admin-demo-shared/demo-calendar";
import { DEMO_CURRENCY } from "@/features/admin-demo-shared/demo-seed";
import {
  paymentAnalyticsDemoModel,
  paymentDemoCountTrend,
} from "@/features/admin-payment-analytics/payment-analytics-demo-data";
import { providersDemoStatusSummary } from "@/features/admin-providers/providers-demo-data";
import {
  subscriptionAnalyticsDemoModel,
  subscriptionDemoFailedRenewals7d,
} from "@/features/admin-subscription-analytics/subscription-analytics-demo-data";
import type { AdminDashboardData } from "./admin-dashboard-data";

/*
 * SAMPLE DATA for the operations overview until CAF-FE-021 replaces it with
 * authoritative admin reads. Payment and subscription figures come from the
 * same sample models as the payment and subscription analytics pages, and
 * provider statuses from the providers page, so the demo pages agree.
 */

const TOTAL_USERS_AT_END = 12_480;
const countFormat = new Intl.NumberFormat("en-US");

const registrationsOn = (day: string) =>
  demoDailyValue("dashboard:registrations", day, 14, 0.25);
const activeUsersOn = (day: string) =>
  demoDailyValue("dashboard:dau", day, 1_900, 0.08);

function percentChange(current: number, previous: number): string {
  if (previous <= 0) return "+0.0%";
  const change = ((current - previous) / previous) * 100;
  return `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(1)}%`;
}

function metricValue(
  metrics: readonly Readonly<{ id: string; metric: { state: string } }>[],
  id: string,
): string {
  const metric = metrics.find((item) => item.id === id)?.metric;
  return metric && "value" in metric ? String(metric.value) : "0";
}

/** The sample overview for a reporting period (deterministic). */
export function adminDashboardDemoData(
  preset: AdminRangePreset,
): AdminDashboardData {
  const range = demoRange(preset);
  const days = demoDays(range);
  const lastDay = days.at(-1)!;
  const period = formatUtcRange(range);
  const newUsers = sumDays(days, registrationsOn);
  const usersAtStart = TOTAL_USERS_AT_END - newUsers;
  const dau = activeUsersOn(lastDay);

  const payments = paymentAnalyticsDemoModel({
    currency: DEMO_CURRENCY,
    interval: "day",
    provider: "",
    range: preset,
  });
  const successfulVolume = payments.metrics.find(
    (item) => item.id === "successful-volume",
  )?.metric;
  const successRate = metricValue(payments.metrics, "success-rate");
  const paymentTrend = paymentDemoCountTrend({
    currency: DEMO_CURRENCY,
    interval: preset === "7d" ? "day" : "week",
    provider: "",
    range: preset,
  });

  const subscriptions = subscriptionAnalyticsDemoModel({
    currency: DEMO_CURRENCY,
    owner: "",
    plan: "",
    range: preset,
  });
  const mrr = subscriptions.metrics.find((item) => item.id === "mrr")?.metric;
  const registrationBuckets = demoBuckets(
    days,
    preset === "90d" ? "week" : "day",
  );

  const providerRows: AdminSummaryRow[] = providersDemoStatusSummary().map(
    (provider) => ({
      display: "badge",
      id: provider.id,
      label: provider.name,
      tone: provider.status === "operational" ? "success" : "neutral",
      value: provider.status === "operational" ? "Active" : "Inactive",
    }),
  );

  return {
    kpis: {
      dailyActiveUsers: {
        context: `DAU/MAU ${Math.round((dau / 6_150) * 100)}%`,
        delta: {
          label: percentChange(dau, activeUsersOn(days[0]!)),
          trend: dau >= activeUsersOn(days[0]!) ? "up" : "down",
        },
        state: "ready",
        value: countFormat.format(dau),
      },
      paymentVolume:
        successfulVolume?.state === "ready"
          ? { ...successfulVolume, context: `${successRate} success rate` }
          : compactMoneyMetric(0, DEMO_CURRENCY),
      recurringRevenue:
        mrr?.state === "ready"
          ? {
              ...mrr,
              context: `${metricValue(subscriptions.metrics, "active")} active subscriptions`,
            }
          : compactMoneyMetric(0, DEMO_CURRENCY),
      totalUsers: {
        context: `${countFormat.format(newUsers)} new in the period`,
        delta: {
          label: percentChange(TOTAL_USERS_AT_END, usersAtStart),
          trend: "up",
        },
        state: "ready",
        value: countFormat.format(TOTAL_USERS_AT_END),
      },
    },
    kycQueue: {
      rows: [
        { id: "pending", label: "Pending", value: "14" },
        { id: "in-progress", label: "In progress", value: "38" },
        {
          id: "rejected",
          label: "Rejected (7d)",
          tone: "danger",
          value: "9",
        },
      ],
      state: "ready",
    },
    paymentProviders: { rows: providerRows, state: "ready" },
    payments: {
      categories: paymentTrend.categories,
      series: [
        { label: "Successful", series: 1, values: paymentTrend.successful },
        { label: "Failed", series: 2, values: paymentTrend.failed },
      ],
      state: "ready",
      summary: `Sample data: successful and failed payments per ${preset === "7d" ? "day" : "week"}, ${period}.`,
    },
    period: { preset, range },
    registrations: {
      categories: registrationBuckets.map((bucket) => bucket.label),
      series: [
        {
          label: "Registrations",
          series: 1,
          values: registrationBuckets.map((bucket) =>
            sumDays(bucket.days, registrationsOn),
          ),
        },
      ],
      state: "ready",
      summary: `Sample data: new registrations per ${preset === "90d" ? "week" : "day"}, ${period}.`,
    },
    subscriptionsNeedingAttention: {
      rows: [
        {
          id: "past-due",
          label: "Past due",
          tone: "danger",
          value: metricValue(subscriptions.metrics, "past-due"),
        },
        {
          id: "cancelling",
          label: "Cancel at period end",
          value: metricValue(subscriptions.metrics, "cancel-at-period-end"),
        },
        {
          id: "failed",
          label: "Failed renewals (7d)",
          value: String(subscriptionDemoFailedRenewals7d()),
        },
      ],
      state: "ready",
    },
  };
}

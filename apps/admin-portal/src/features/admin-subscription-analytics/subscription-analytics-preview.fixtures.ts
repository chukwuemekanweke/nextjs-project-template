import { compactMoneyMetric, countMetric } from "@/components/admin-patterns";
import type { SubscriptionAnalyticsModel } from "./subscription-analytics-model";

// Test-only preview data (synthetic); never imported by production code.
const months = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];

export const subscriptionAnalyticsPreview: SubscriptionAnalyticsModel = {
  reportedCurrencyCode: "NGN",
  activeTrend: {
    categories: months,
    series: [
      {
        label: "Active",
        series: 1,
        values: [1_024, 1_061, 1_098, 1_131, 1_168, 1_204],
      },
    ],
    state: "ready",
    summary: "Active subscriptions grew every month from June to November.",
  },
  lifecycleTrend: {
    categories: months,
    series: [
      { label: "New", series: 1, values: [96, 104, 118, 121, 131, 142] },
      { label: "Churned", series: 2, values: [41, 44, 39, 42, 39, 37] },
    ],
    state: "ready",
    summary: "New subscriptions exceeded churned subscriptions in each month.",
  },
  metrics: [
    {
      id: "active",
      label: "Active subscriptions",
      metric: {
        delta: { label: "+3.1%", trend: "up" },
        state: "ready",
        value: "1,204",
      },
    },
    {
      id: "mrr",
      label: "MRR (NGN)",
      metric: compactMoneyMetric(620_000_000, "NGN"),
    },
    {
      id: "arr",
      label: "ARR (NGN)",
      metric: compactMoneyMetric(7_440_000_000, "NGN"),
    },
    {
      id: "renewal-success",
      label: "Renewal success",
      metric: { state: "ready", value: "94.8%" },
    },
    { id: "new", label: "New", metric: countMetric(142) },
    { id: "churned", label: "Churned", metric: countMetric(37) },
    { id: "past-due", label: "Past due", metric: countMetric(23) },
    {
      id: "cancel-at-period-end",
      label: "Cancel at period end",
      metric: countMetric(41),
    },
  ],
  mrrTrend: {
    categories: months,
    series: [
      {
        label: "MRR",
        series: 1,
        values: [
          512_000_000, 538_000_000, 561_000_000, 579_000_000, 600_000_000,
          620_000_000,
        ],
      },
    ],
    state: "ready",
    summary:
      "Monthly recurring revenue rose every month from June to November.",
  },
  planBreakdown: {
    segments: [
      { label: "Basic", series: 1, value: 512 },
      { label: "Standard", series: 4, value: 498 },
      { label: "Premium", series: 3, value: 194 },
    ],
    state: "ready",
    summary: "512 Basic, 498 Standard and 194 Premium active subscriptions.",
  },
  statusBreakdown: {
    segments: [
      {
        color: "var(--color-success)",
        label: "Active",
        series: 1,
        value: 1_204,
      },
      {
        color: "var(--color-danger)",
        label: "Cancelled",
        series: 4,
        value: 212,
      },
      { color: "var(--color-warning)", label: "Expired", series: 3, value: 96 },
    ],
    state: "ready",
    summary: "1,204 Active, 212 Cancelled and 96 Expired subscriptions.",
  },
  renewalTrend: {
    categories: months,
    series: [
      {
        label: "Successful",
        series: 1,
        values: [201, 214, 228, 236, 241, 246],
      },
      { label: "Failed", series: 2, values: [14, 12, 15, 11, 13, 13] },
    ],
    state: "ready",
    summary: "Successful renewals exceeded failed renewals every month.",
  },
  renewalPipeline:
    "Pending 4 · Awaiting reconciliation 1 · Failed payment attempts 19",
  reportingRange: { end: "2026-11-25", start: "2026-06-01" },
  subscriptionsHref: "/subscriptions",
};

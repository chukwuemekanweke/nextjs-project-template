import { compactMoneyMetric, countMetric } from "@/components/admin-patterns";
import type { PaymentAnalyticsModel } from "./payment-analytics-model";

// Test-only preview data (synthetic); never imported by production code.
const days = [
  "12 Nov",
  "13 Nov",
  "14 Nov",
  "15 Nov",
  "16 Nov",
  "17 Nov",
  "18 Nov",
  "19 Nov",
  "20 Nov",
  "21 Nov",
  "22 Nov",
  "23 Nov",
  "24 Nov",
  "25 Nov",
];
const successful = [
  5100, 6200, 5800, 6400, 7000, 6600, 7200, 6900, 7600, 7400, 8000, 7700, 8300,
  7900,
];
const failed = [
  120, 180, 90, 150, 220, 110, 140, 190, 80, 160, 130, 210, 100, 170,
];

export const paymentAnalyticsPreview: PaymentAnalyticsModel = {
  reportedCurrencyCode: "NGN",
  intents: {
    state: "ready",
    rows: [
      {
        amount: 84_000,
        count: 32,
        currencyCode: "NGN",
        id: "subscriptions",
        label: "Subscription purchase",
        successRate: "93.8%",
      },
      {
        amount: 21_000,
        count: 14,
        currencyCode: "NGN",
        id: "wallet-top-up",
        label: "Wallet top-up",
        successRate: "92.9%",
      },
    ],
  },
  metrics: [
    { id: "transactions", label: "Transactions", metric: countMetric(48) },
    {
      id: "volume",
      label: "Processed volume",
      metric: compactMoneyMetric(125_400, "NGN"),
    },
    {
      id: "successful-volume",
      label: "Successful volume",
      metric: compactMoneyMetric(123_100, "NGN"),
    },
    {
      id: "success-rate",
      label: "Success rate",
      metric: { state: "ready", value: "91.7%" },
    },
    {
      id: "failed-volume",
      label: "Failed volume",
      metric: compactMoneyMetric(2050, "NGN"),
    },
    {
      id: "processing-volume",
      label: "Processing volume",
      metric: {
        context: "1 transaction",
        exactValue: "NGN 250.00",
        state: "ready",
        value: "₦250.00",
      },
    },
    {
      id: "average",
      label: "Average value",
      metric: compactMoneyMetric(2612.5, "NGN"),
    },
  ],
  providers: {
    state: "ready",
    rows: [
      {
        amount: 79_000,
        count: 29,
        currencyCode: "NGN",
        id: "fixture-pay",
        label: "FixturePay",
        successRate: "93.1%",
      },
      {
        amount: 46_400,
        count: 19,
        currencyCode: "NGN",
        id: "sample-gateway",
        label: "Sample Gateway",
        successRate: "89.5%",
      },
    ],
  },
  reportingRange: { end: "2026-11-25", start: "2026-10-27" },
  statusBreakdown: {
    segments: [
      { label: "Successful", series: 1, value: 44 },
      { label: "Failed", series: 3, value: 3 },
      { label: "Processing", series: 4, value: 1 },
    ],
    state: "ready",
    summary: "44 successful, 3 failed and 1 processing payment.",
  },
  volumeTrend: {
    categories: days,
    series: [
      { label: "Successful", series: 1, values: successful },
      { label: "Failed", series: 2, values: failed },
    ],
    state: "ready",
    summary:
      "Successful volume rose over the 14 reported days; failed volume stayed low.",
  },
};

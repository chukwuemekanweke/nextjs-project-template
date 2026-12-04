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
  510_000, 620_000, 580_000, 640_000, 700_000, 660_000, 720_000, 690_000,
  760_000, 740_000, 800_000, 770_000, 830_000, 790_000,
];
const failed = [
  12_000, 18_000, 9_000, 15_000, 22_000, 11_000, 14_000, 19_000, 8_000, 16_000,
  13_000, 21_000, 10_000, 17_000,
];

export const paymentAnalyticsPreview: PaymentAnalyticsModel = {
  reportedCurrencyCode: "NGN",
  intents: {
    state: "ready",
    rows: [
      {
        amountMinor: 8_400_000,
        count: 32,
        currencyCode: "NGN",
        id: "subscriptions",
        label: "Subscription purchase",
        successRate: "93.8%",
      },
      {
        amountMinor: 2_100_000,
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
      metric: compactMoneyMetric(12_540_000, "NGN"),
    },
    {
      id: "successful-volume",
      label: "Successful volume",
      metric: compactMoneyMetric(12_310_000, "NGN"),
    },
    {
      id: "success-rate",
      label: "Success rate",
      metric: { state: "ready", value: "91.7%" },
    },
    {
      id: "failed-volume",
      label: "Failed volume",
      metric: compactMoneyMetric(205_000, "NGN"),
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
      metric: compactMoneyMetric(261_250, "NGN"),
    },
  ],
  providers: {
    state: "ready",
    rows: [
      {
        amountMinor: 7_900_000,
        count: 29,
        currencyCode: "NGN",
        id: "fixture-pay",
        label: "FixturePay",
        successRate: "93.1%",
      },
      {
        amountMinor: 4_640_000,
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

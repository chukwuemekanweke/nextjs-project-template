import type {
  AdminChartData,
  AdminMetric,
  AdminRangePreset,
  AdminSummaryData,
  UtcDateRange,
} from "@/components/admin-patterns";

/*
 * Data contract for the admin operations overview (reference
 * `AdminDashboard`). Each panel carries its own state so live reads can be
 * wired one at a time by the analytics/operations tickets. Today the route
 * renders `adminDashboardDemoData` inside a `DemoDataScope` (sample data,
 * CAF-FE-021 replaces it). When a panel gets a live read, its failure is
 * that panel's error state, never sample figures.
 */

export type AdminDashboardData = Readonly<{
  period: Readonly<{
    preset: AdminRangePreset;
    /** UTC days the figures cover, when a source reports them. */
    range?: UtcDateRange;
    /** Why the period cannot be changed (no live source yet). */
    unavailableReason?: string;
  }>;
  kpis: Readonly<{
    totalUsers: AdminMetric;
    dailyActiveUsers: AdminMetric;
    paymentVolume: AdminMetric;
    recurringRevenue: AdminMetric;
  }>;
  registrations: AdminChartData;
  payments: AdminChartData;
  kycQueue: AdminSummaryData;
  subscriptionsNeedingAttention: AdminSummaryData;
  paymentProviders: AdminSummaryData;
}>;

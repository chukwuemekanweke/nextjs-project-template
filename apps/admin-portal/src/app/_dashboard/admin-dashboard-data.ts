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
 * wired independently to the live analytics and operations reads by
 * `AdminDashboardLive`. A panel's failure is that panel's error or permission
 * state, never sample figures.
 */

export type AdminDashboardData = Readonly<{
  period: Readonly<{
    preset: AdminRangePreset;
    /** UTC days the figures cover, when a source reports them. */
    range?: UtcDateRange;
    /** Why the period cannot be changed, when a supplied source cannot re-query. */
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

"use client";

import Link from "next/link";
import { DashboardHeader } from "@template/dashboard-ui";
import {
  ActivityIcon,
  Alert,
  Button,
  CreditCardIcon,
  RepeatIcon,
  UsersIcon,
} from "@template/ui-core";
import {
  AdminChartSection,
  AdminKpiCard,
  AdminKpiGrid,
  AdminRangeFilter,
  AdminSummaryCard,
  AdminSummaryGrid,
  type AdminRangePreset,
} from "@/components/admin-patterns";
import type { AdminDashboardData } from "./admin-dashboard-data";

const countFormatter = new Intl.NumberFormat("en-US");

/**
 * Operations overview (reference `AdminDashboard`, all four variants share
 * this one responsive composition). It renders the state it is given; the
 * route decides the source. Only panels whose route is published get an
 * "Open …" action (registrations report, KYC monitoring); subscriptions and
 * providers have no admin route yet, so their reference actions are omitted.
 */
export function AdminDashboard({
  data,
  onPeriodChange,
}: Readonly<{
  data: AdminDashboardData;
  /** Only when a live source can re-query for the chosen period. */
  onPeriodChange?: (preset: AdminRangePreset) => void;
}>) {
  const unavailableCount = countUnavailablePanels(data);

  return (
    <section className="grid gap-5 md:gap-6">
      <DashboardHeader
        actions={
          <AdminRangeFilter
            disabled={Boolean(data.period.unavailableReason)}
            disabledReason={data.period.unavailableReason}
            onChange={onPeriodChange}
            range={data.period.range}
            value={data.period.preset}
          />
        }
        description="Platform health across users, payments and subscriptions."
        title="Operations overview"
      />
      {unavailableCount > 0 ? (
        <Alert title="Some figures are not available yet" variant="info">
          Panels marked &ldquo;Not available&rdquo; fill in as each source is
          connected. They never show sample or estimated figures.
        </Alert>
      ) : null}
      <AdminKpiGrid>
        <AdminKpiCard
          icon={<UsersIcon />}
          label="Total users"
          metric={data.kpis.totalUsers}
        />
        <AdminKpiCard
          icon={<ActivityIcon />}
          label="Daily active users"
          metric={data.kpis.dailyActiveUsers}
        />
        <AdminKpiCard
          icon={<CreditCardIcon />}
          label="Payment volume"
          metric={data.kpis.paymentVolume}
        />
        <AdminKpiCard
          icon={<RepeatIcon />}
          label="MRR"
          metric={data.kpis.recurringRevenue}
        />
      </AdminKpiGrid>
      {/* Reference `.g2`: two charts side by side when 340px each fit. */}
      <div className="grid min-w-0 grid-cols-1 gap-5 md:gap-6 lg:grid-cols-2">
        <AdminChartSection
          actions={
            <Link
              className="text-small text-brand-ink font-medium hover:underline"
              href="/analytics/registrations"
            >
              Open report
            </Link>
          }
          data={data.registrations}
          formatValue={(value) => countFormatter.format(value)}
          kind="area"
          title="New registrations"
        />
        <AdminChartSection
          data={data.payments}
          formatValue={(value) => countFormatter.format(value)}
          kind="bars"
          title="Payments · successful vs failed"
        />
      </div>
      <AdminSummaryGrid>
        <AdminSummaryCard
          action={
            <Button asChild size="sm" variant="secondary">
              <Link href="/kyc">Open KYC monitoring</Link>
            </Button>
          }
          data={data.kycQueue}
          title="KYC queue"
        />
        <AdminSummaryCard
          data={data.subscriptionsNeedingAttention}
          title="Subscriptions needing attention"
        />
        <AdminSummaryCard
          data={data.paymentProviders}
          title="Payment providers"
        />
      </AdminSummaryGrid>
    </section>
  );
}

function countUnavailablePanels(data: AdminDashboardData): number {
  return [
    ...Object.values(data.kpis),
    data.registrations,
    data.payments,
    data.kycQueue,
    data.subscriptionsNeedingAttention,
    data.paymentProviders,
  ].filter((panel) => panel.state === "unavailable").length;
}

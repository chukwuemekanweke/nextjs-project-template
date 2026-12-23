"use client";

import Link from "next/link";
import { AdminPageHeader } from "@/components/integration-status";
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
 * route decides the source. Ready panels carry the reference actions
 * (registrations report, KYC monitoring, subscriptions, providers).
 */
export function AdminDashboard({
  data,
  links = {
    kyc: "/kyc",
    providers: "/providers",
    registrations: "/analytics/registrations",
    subscriptions: "/subscriptions",
  },
  onPeriodChange,
  onRetry,
}: Readonly<{
  data: AdminDashboardData;
  links?: Readonly<{
    kyc?: string;
    providers?: string;
    registrations?: string;
    subscriptions?: string;
  }>;
  /** Only when a live source can re-query for the chosen period. */
  onPeriodChange?: (preset: AdminRangePreset) => void;
  /** Retries only reads that are currently failed. */
  onRetry?: () => void;
}>) {
  const unavailableCount = countUnavailablePanels(data);
  const errorCount = countErrorPanels(data);

  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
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
        <Alert title="Some figures are unavailable" variant="info">
          A panel can be unavailable because you lack permission or because no
          data was reported for the selected period.
        </Alert>
      ) : null}
      {errorCount > 0 ? (
        <Alert title="Some dashboard data could not be loaded" variant="error">
          <div className="flex flex-wrap items-center gap-3">
            <span>Other panels remain available.</span>
            {onRetry ? (
              <Button onClick={onRetry} size="sm" variant="secondary">
                Retry failed panels
              </Button>
            ) : null}
          </div>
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
            links.registrations &&
            (data.registrations.state === "ready" ||
              data.registrations.state === "empty") ? (
              <Link
                className="text-small text-brand-ink font-medium hover:underline"
                href={links.registrations}
              >
                Open report
              </Link>
            ) : undefined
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
          title="Payments · successful vs unsuccessful"
        />
      </div>
      <AdminSummaryGrid>
        <AdminSummaryCard
          action={
            links.kyc && data.kycQueue.state === "ready" ? (
              <Button asChild size="sm" variant="secondary">
                <Link href={links.kyc}>Open KYC monitoring</Link>
              </Button>
            ) : undefined
          }
          data={data.kycQueue}
          title="KYC queue"
        />
        <AdminSummaryCard
          action={
            links.subscriptions &&
            data.subscriptionsNeedingAttention.state === "ready" ? (
              <Button asChild size="sm" variant="secondary">
                <Link href={links.subscriptions}>Review subscriptions</Link>
              </Button>
            ) : undefined
          }
          data={data.subscriptionsNeedingAttention}
          title="Subscriptions needing attention"
        />
        <AdminSummaryCard
          action={
            links.providers && data.paymentProviders.state === "ready" ? (
              <Button asChild size="sm" variant="secondary">
                <Link href={links.providers}>View providers</Link>
              </Button>
            ) : undefined
          }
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

function countErrorPanels(data: AdminDashboardData): number {
  return [
    ...Object.values(data.kpis),
    data.registrations,
    data.payments,
    data.kycQueue,
    data.subscriptionsNeedingAttention,
    data.paymentProviders,
  ].filter((panel) => panel.state === "error").length;
}

"use client";

import Link from "next/link";
import {
  Avatar,
  SegmentedControl,
  buttonVariants,
  type TableColumn,
} from "@template/ui-core";
import {
  ADMIN_FILTERS_UNAVAILABLE,
  AdminDateTime,
  AdminSectionForbidden,
  AdminListCard,
  AdminListPager,
  AdminListTable,
  formatAdminDate,
  type AdminMetric,
  type AdminReportingRange,
} from "@/components/admin-patterns";
import {
  AnalyticsScreenLayout,
  UtcDateRangeFields,
} from "../admin-analytics-shared/analytics-layout";
import type {
  ActiveUserAnalyticsFilters,
  ActiveUserAnalyticsModel,
  ActiveUserRow,
} from "./active-user-analytics-model";

const RANGE_OPTIONS: readonly { label: string; value: AdminReportingRange }[] =
  [
    { label: "7d", value: "7d" },
    { label: "30d", value: "30d" },
    { label: "90d", value: "90d" },
    { label: "Custom", value: "custom" },
  ];

const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/**
 * Active-user analytics (reference `AdminActiveUsers`). Controlled: the
 * reporting period and the selected chart day are owned by the caller,
 * which loads that day's active users (`model.listDate` when no day is
 * chosen, the latest reported day). Changing the period clears the day.
 */
export function ActiveUserAnalyticsScreen({
  filters,
  model,
  onFiltersChange,
  onFirstPage,
  onNext,
  onPageChange,
  onPrevious,
}: Readonly<{
  filters: ActiveUserAnalyticsFilters;
  model: ActiveUserAnalyticsModel;
  onFiltersChange?: (filters: ActiveUserAnalyticsFilters) => void;
  onFirstPage?: () => void;
  onNext?: () => void;
  onPageChange?: (page: number) => void;
  onPrevious?: () => void;
}>) {
  const listDate = filters.selectedDate ?? model.listDate ?? null;
  const selectedDay = model.days.find((day) => day.date === listDate);

  function changeRange(range: AdminReportingRange) {
    onFiltersChange?.({ ...filters, range, selectedDate: null });
  }

  function selectChartDate(label: string | null) {
    const day = model.days.find((item) => item.label === label);
    onFiltersChange?.({ ...filters, selectedDate: day?.date ?? null });
  }

  const wired = Boolean(onFiltersChange);
  const listDateLabel = formatAdminDate(listDate);
  const anchor = model.reportingRange?.end;
  const anchorLabel = anchor
    ? dayMonth.format(new Date(`${anchor}T00:00:00Z`))
    : null;

  return (
    <AnalyticsScreenLayout
      actions={
        <span title={wired ? undefined : ADMIN_FILTERS_UNAVAILABLE}>
          <SegmentedControl
            aria-label="Reporting period"
            disabled={!wired}
            onValueChange={changeRange}
            options={RANGE_OPTIONS}
            value={filters.range}
          />
        </span>
      }
      charts={[
        {
          data: model.trend,
          description: "All dates in UTC · today may still be updating",
          id: "active-users",
          kind: "area",
          selection: {
            disabledReason: ADMIN_FILTERS_UNAVAILABLE,
            hint: "Click a day to see who was active",
            label: "Activity date",
            onSelect: wired ? selectChartDate : undefined,
            selected: selectedDay?.label ?? null,
          },
          title: "Daily active users",
        },
      ]}
      description="Engagement from qualifying authenticated activity. Token refreshes don't count."
      filters={
        filters.range === "custom" ? (
          <UtcDateRangeFields
            onChange={
              wired
                ? (customRange) =>
                    onFiltersChange?.({
                      ...filters,
                      customRange,
                      selectedDate: null,
                    })
                : undefined
            }
            value={filters.customRange}
          />
        ) : undefined
      }
      metrics={[
        {
          id: "dau",
          label: anchorLabel ? `DAU · ${anchorLabel}` : "DAU",
          metric: model.metrics.dau,
        },
        {
          id: "wau",
          label: "WAU · 7-day",
          metric: withContext(model.metrics.wau, "rolling window"),
        },
        {
          id: "mau",
          label: "MAU · 30-day",
          metric: withContext(model.metrics.mau, "rolling window"),
        },
        {
          id: "stickiness",
          label: "Stickiness",
          metric: model.metrics.stickiness,
        },
      ]}
      title="Active users"
    >
      <AdminListCard
        actions={
          <span className="text-small text-fg-subtle">
            Last active ≠ last login
          </span>
        }
        footer={
          <AdminListPager
            label="Active-user pages"
            onNext={onNext}
            onPageChange={onPageChange}
            onPrevious={onPrevious}
            state={model.users}
          />
        }
        title={
          listDateLabel
            ? `Active on ${listDateLabel}`
            : "Active users in the reporting period"
        }
      >
        {model.users.state === "forbidden" ? (
          <AdminSectionForbidden
            permission={model.users.permission}
            requestDetails={model.users.requestDetails}
            resourceLabel="Active-user list"
          />
        ) : (
          <AdminListTable
            caption={
              listDateLabel
                ? `Users active on ${listDateLabel} (UTC)`
                : "Active users"
            }
            columns={activeColumns(Boolean(listDateLabel))}
            emptyTitle="No active users on this UTC day"
            keyField={(row) => row.id}
            loadingLabel="Loading active users"
            onFirstPage={onFirstPage}
            onPageChange={onPageChange}
            state={model.users}
          />
        )}
      </AdminListCard>
    </AnalyticsScreenLayout>
  );
}

function withContext(metric: AdminMetric, context: string): AdminMetric {
  return metric.state === "ready" && !metric.context
    ? { ...metric, context }
    : metric;
}

/** Times only within a named UTC day (reference "08:10"). */
function activeColumns(
  withinDay: boolean,
): readonly TableColumn<ActiveUserRow>[] {
  const activity = (value: string) => (
    <AdminDateTime timeOnly={withinDay} value={value} zone="hidden" />
  );
  return [
    {
      header: "User",
      cell: (row) => (
        <div className="flex items-center gap-2.5">
          <Avatar decorative name={row.fullName} src={row.avatarUrl} />
          <div className="min-w-0 leading-tight">
            <p className="text-fg font-medium">{row.fullName}</p>
            <p className="text-caption text-fg-subtle font-normal">
              {row.email}
            </p>
          </div>
        </div>
      ),
    },
    {
      header: "First activity",
      cell: (row) => activity(row.firstActivityAtUtc),
    },
    {
      header: "Last activity",
      cell: (row) => activity(row.lastActivityAtUtc),
    },
    {
      header: "Activity",
      align: "right",
      cell: (row) => row.activityCount.toLocaleString("en-GB"),
    },
    {
      header: "Last login",
      cell: (row) => <AdminDateTime value={row.lastLoginAtUtc} zone="hidden" />,
    },
    {
      header: "Actions",
      hideHeader: true,
      mobileLabel: "",
      align: "right",
      cell: (row) =>
        row.detailHref ? (
          <Link
            aria-label={`Details for ${row.fullName}`}
            className={buttonVariants({ size: "sm", variant: "secondary" })}
            href={row.detailHref}
          >
            Details
          </Link>
        ) : null,
    },
  ];
}

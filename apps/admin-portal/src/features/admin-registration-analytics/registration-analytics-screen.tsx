"use client";

import Link from "next/link";
import {
  Avatar,
  CalendarIcon,
  CloseIcon,
  SegmentedControl,
  buttonVariants,
  type TableColumn,
} from "@template/ui-core";
import {
  ADMIN_FILTERS_UNAVAILABLE,
  AdminDateTime,
  AdminFilterBar,
  AdminSectionForbidden,
  AdminListCard,
  AdminListPager,
  AdminListTable,
  AdminSearchFilter,
  formatUtcRange,
  type AdminMetric,
} from "@/components/admin-patterns";
import {
  AnalyticsReportingPeriodFields,
  AnalyticsScreenLayout,
  type AnalyticsMetric,
  type AnalyticsReportingPeriod,
} from "../admin-analytics-shared/analytics-layout";
import {
  REGISTRATION_GRANULARITIES,
  isSameUtcRange,
  type RegistrationAnalyticsFilters,
  type RegistrationAnalyticsModel,
  type RegistrationGranularity,
  type RegistrationUser,
} from "./registration-analytics-model";

const granularityLabels: Readonly<Record<RegistrationGranularity, string>> = {
  day: "Day",
  month: "Month",
  week: "Week",
  year: "Year",
};

/**
 * Registration analytics (reference `AdminRegistrations`). Controlled:
 * filters, the selected chart period and the page are owned by the caller,
 * which loads the matching users. Changing the range or granularity clears
 * the selected period, since the chart periods change with them. Figures
 * the source does not report are omitted rather than shown as placeholders.
 */
export function RegistrationAnalyticsScreen({
  filters,
  model,
  onFiltersChange,
  onFirstPage,
  onNext,
  onPageChange,
  onPrevious,
  supportsSearch = true,
}: Readonly<{
  filters: RegistrationAnalyticsFilters;
  model: RegistrationAnalyticsModel;
  onFiltersChange?: (filters: RegistrationAnalyticsFilters) => void;
  onFirstPage?: () => void;
  onNext?: () => void;
  onPageChange?: (page: number) => void;
  onPrevious?: () => void;
  /** Whether the user source can search; without it the search is omitted. */
  supportsSearch?: boolean;
}>) {
  const selectedPeriod = model.periods.find((period) =>
    isSameUtcRange(period.range, filters.selectedPeriod),
  );

  function changePeriod(period: AnalyticsReportingPeriod) {
    onFiltersChange?.({ ...filters, ...period, selectedPeriod: null });
  }

  function changeGranularity(granularity: RegistrationGranularity) {
    onFiltersChange?.({ ...filters, granularity, selectedPeriod: null });
  }

  function selectChartPeriod(label: string | null) {
    const period = model.periods.find((item) => item.label === label);
    onFiltersChange?.({ ...filters, selectedPeriod: period?.range ?? null });
  }

  const wired = Boolean(onFiltersChange);
  const metrics: AnalyticsMetric[] = [
    { id: "total", label: "Total users", metric: model.metrics.total },
    ...(model.metrics.period
      ? [
          {
            id: "period",
            label: "New in period",
            metric: model.metrics.period,
          },
        ]
      : []),
    { id: "today", label: "New today", metric: model.metrics.today },
    { id: "week", label: "New this week", metric: model.metrics.week },
    { id: "month", label: "New this month", metric: model.metrics.month },
  ].filter((item) => reported(item.metric));

  return (
    <AnalyticsScreenLayout
      actions={
        <AnalyticsReportingPeriodFields
          onChange={wired ? changePeriod : undefined}
          reportedRange={model.reportingRange}
          value={{ customRange: filters.customRange, range: filters.range }}
        />
      }
      charts={[
        {
          actions: (
            <span title={wired ? undefined : ADMIN_FILTERS_UNAVAILABLE}>
              <SegmentedControl
                aria-label="Granularity"
                disabled={!wired}
                onValueChange={changeGranularity}
                options={REGISTRATION_GRANULARITIES.map((value) => ({
                  label: granularityLabels[value],
                  value,
                }))}
                value={filters.granularity}
              />
            </span>
          ),
          data: model.trend,
          description: "All dates in UTC",
          id: "registrations",
          kind: "area",
          selection: {
            disabledReason: ADMIN_FILTERS_UNAVAILABLE,
            label: "Registration period",
            onSelect: wired ? selectChartPeriod : undefined,
            selected: selectedPeriod?.label ?? null,
          },
          title: "New registrations",
        },
      ]}
      description="Who is signing up, and how fast."
      metrics={metrics}
      title="Registrations"
    >
      <AdminListCard
        actions={
          <span className="text-small text-fg-subtle">
            Last login = most recent successful sign-in
          </span>
        }
        footer={
          <AdminListPager
            label="Registration pages"
            onNext={onNext}
            onPageChange={onPageChange}
            onPrevious={onPrevious}
            state={model.users}
          />
        }
        title="Users registered in period"
        toolbar={
          filters.selectedPeriod || supportsSearch ? (
            <AdminFilterBar label="Registered user filters">
              {filters.selectedPeriod ? (
                <SelectedPeriodChip
                  label={formatUtcRange(filters.selectedPeriod)}
                  onClear={wired ? () => selectChartPeriod(null) : undefined}
                />
              ) : null}
              {supportsSearch ? (
                <AdminSearchFilter
                  className="max-w-[320px]"
                  hideLabel
                  label="Search registered users"
                  onChange={
                    wired
                      ? (query) => onFiltersChange?.({ ...filters, query })
                      : undefined
                  }
                  placeholder="Search name or email"
                  value={filters.query}
                />
              ) : null}
            </AdminFilterBar>
          ) : undefined
        }
      >
        {model.users.state === "forbidden" ? (
          <AdminSectionForbidden
            permission={model.users.permission}
            requestDetails={model.users.requestDetails}
            resourceLabel="Registered users"
          />
        ) : (
          <AdminListTable
            caption={
              filters.selectedPeriod
                ? `Users registered ${formatUtcRange(filters.selectedPeriod)}`
                : "Users registered in the reporting period"
            }
            columns={registrationColumns}
            emptyTitle="No registrations in this period"
            keyField={(row) => row.id}
            loadingLabel="Loading registered users"
            onFirstPage={onFirstPage}
            onPageChange={onPageChange}
            state={model.users}
          />
        )}
      </AdminListCard>
    </AnalyticsScreenLayout>
  );
}

function reported(metric: AdminMetric): boolean {
  return metric.state !== "unavailable";
}

/** Reference "Selected: 24 Nov 2026 ×" chip; clearing lists the whole range. */
function SelectedPeriodChip({
  label,
  onClear,
}: Readonly<{ label: string; onClear?: () => void }>) {
  return (
    <span className="border-border bg-surface-3 text-small text-fg-muted inline-flex min-h-[38px] items-center gap-2 rounded-sm border px-3 font-medium">
      <CalendarIcon size="xs" />
      <span>Selected: {label}</span>
      {onClear ? (
        <button
          aria-label="Clear selected period"
          className="hover:text-fg focus-visible:outline-focus -mr-1 grid size-6 place-items-center rounded-sm focus-visible:outline-2"
          onClick={onClear}
          type="button"
        >
          <CloseIcon size="xs" />
        </button>
      ) : null}
    </span>
  );
}

const registrationColumns: readonly TableColumn<RegistrationUser>[] = [
  {
    header: "User",
    cell: (row) => (
      <div className="flex items-center gap-2.5">
        <Avatar decorative name={row.fullName} src={row.avatarUrl} />
        <div className="min-w-0 leading-tight">
          <p className="text-fg font-medium">{row.fullName}</p>
          <p className="text-caption text-fg-subtle font-normal">{row.email}</p>
        </div>
      </div>
    ),
  },
  {
    header: "Signed up",
    cell: (row) => <AdminDateTime value={row.signedUpAtUtc} zone="hidden" />,
  },
  {
    header: "Last login",
    cell: (row) =>
      row.lastLoginAtUtc ? (
        <AdminDateTime value={row.lastLoginAtUtc} zone="hidden" />
      ) : (
        <span>Never</span>
      ),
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

import { isApiError } from "@template/api-client";
import type {
  SubscriptionAnalyticsDecimal,
  SubscriptionAnalyticsMetric,
  SubscriptionAnalyticsPlansResponse,
  SubscriptionAnalyticsRenewalsResponse,
  SubscriptionAnalyticsRevenue,
  SubscriptionAnalyticsStatusesResponse,
  SubscriptionAnalyticsSummaryResponse,
  SubscriptionAnalyticsTimelineBucket,
  SubscriptionAnalyticsTimelineResponse,
} from "@template/api-client/admin-subscription-analytics";
import type { AdminSubscriptionPlanResponse } from "@template/api-client/admin-subscription-plans";
import type { AdminTenant } from "@template/api-client/admin-tenants";
import type { CurrencyResponse } from "@template/api-client/reference-data";
import {
  countMetric,
  forbiddenDetailsFromError,
  formatUtcRange,
  supportReference,
  withMetricContext,
  type AdminChartData,
  type AdminChartSelection,
  type AdminDonutData,
  type AdminDonutSegment,
  type AdminMetric,
  type AdminOption,
  type AdminOptionsState,
  type UtcDateRange,
} from "@/components/admin-patterns";
import type { AnalyticsScreenState } from "../admin-analytics-shared/analytics-layout";
import {
  formatMinorAmount,
  minorAmountMetric,
} from "../admin-analytics-shared/analytics-money";
import {
  bucketRange,
  drillDownStatus,
  type DrillDownFilterLabels,
  type SubscriptionAnalyticsDrillDown,
} from "./subscription-analytics-drilldown";
import type {
  SubscriptionAnalyticsCurrency,
  SubscriptionAnalyticsFilters,
  SubscriptionAnalyticsModel,
  SubscriptionCurrencyRevenue,
} from "./subscription-analytics-model";
import { subscriptionsListHref } from "./subscription-analytics-url";

/*
 * Maps the backend subscription analytics reads into the screen model.
 * Nothing is aggregated client-side: counts, rates, plan percentages, MRR
 * and ARR are backend values. Revenue rows are only *selected* by currency
 * id, never added across currencies.
 */

/** A settled-or-pending read, as returned by `useQuery`. */
export type AnalyticsRead<T> = Readonly<{
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  isPlaceholderData?: boolean;
}>;

export type SubscriptionAnalyticsReads = Readonly<{
  summary: AnalyticsRead<SubscriptionAnalyticsSummaryResponse>;
  timeline: AnalyticsRead<SubscriptionAnalyticsTimelineResponse>;
  renewals: AnalyticsRead<SubscriptionAnalyticsRenewalsResponse>;
  plans: AnalyticsRead<SubscriptionAnalyticsPlansResponse>;
  statuses: AnalyticsRead<SubscriptionAnalyticsStatusesResponse>;
}>;

/** Opens the records dialog for one figure. */
export type SubscriptionAnalyticsDrill = (
  drillDown: SubscriptionAnalyticsDrillDown,
) => void;

export const SUBSCRIPTION_ANALYTICS_PERMISSION = "subscriptions.analytics.read";
const SUMMARY_PATH = "/api/v1/admin/subscriptions/analytics/summary";
const NOUN = "Subscription analytics";

/* ------------------------------------------------------------------------ */
/* Errors                                                                    */
/* ------------------------------------------------------------------------ */

/**
 * One message per failure class (401, 400, network, server, other), with the
 * backend's support ids when the problem carries safe ones. 403 is handled
 * separately as the forbidden screen. The stable problem `code` refines the
 * class; the status (`kind`) is the fallback for codes this screen does not
 * know.
 */
export function subscriptionAnalyticsErrorMessage(
  error: unknown,
  noun = NOUN,
): string {
  if (!isApiError(error)) return `${noun} could not be loaded.`;
  const reference = supportReference(error);
  if (error.code === "validation_failed") {
    return `The selected filters were not accepted. Choose a reporting period of at most 366 days and try again.${reference}`;
  }
  if (error.code === "currency_not_found") {
    return `The selected currency is no longer recognized. Choose another currency.${reference}`;
  }
  switch (error.kind) {
    case "unauthorized":
      return "Your session has expired. Sign in again to view subscription analytics.";
    case "forbidden":
      return `You don't have permission to view ${noun.toLowerCase()}.${reference}`;
    case "validation":
      return `The selected filters were not accepted. Choose a reporting period of at most 366 days and try again.${reference}`;
    case "network":
    case "timeout":
      return `${noun} could not be reached. Check your connection and try again.`;
    case "server":
      return `${noun} are temporarily unavailable. Try again shortly.${reference}`;
    default:
      return `${noun} could not be loaded.${reference}`;
  }
}

/* ------------------------------------------------------------------------ */
/* Filter options                                                            */
/* ------------------------------------------------------------------------ */

type PlanDirectoryRead = AnalyticsRead<
  readonly AdminSubscriptionPlanResponse[]
>;

/** Plan options from the admin plan directory (backend plan ids). */
export function mapPlanOptions(
  read: PlanDirectoryRead,
  selectedId: string,
): AdminOptionsState {
  if (read.isPending) return { state: "loading" };
  if (read.error || !read.data) {
    return {
      message: isForbidden(read.error)
        ? "You don't have permission to list plans."
        : "Plans could not be loaded.",
      state: "error",
    };
  }
  const options: AdminOption[] = read.data.map((plan) => ({
    label: plan.isActive ? plan.name : `${plan.name} (inactive)`,
    value: plan.id,
  }));
  return {
    options: keepSelected(options, selectedId, "Selected plan"),
    state: "ready",
  };
}

type CurrencyDirectoryRead = AnalyticsRead<readonly CurrencyResponse[]>;

/**
 * Currency options from the recognized-currency directory, so a currency
 * that only appears in history (deactivated, no current revenue) can still
 * be chosen. A currency the summary reported but the directory lacks is
 * kept, labelled by its code. Values are backend currency ids.
 */
export function mapCurrencyOptions(
  directory: CurrencyDirectoryRead,
  summary: AnalyticsRead<SubscriptionAnalyticsSummaryResponse>,
  selectedId: string,
): AdminOptionsState {
  const byId = new Map<string, string>();
  for (const currency of directory.data ?? []) {
    const label = `${currency.currencyCode} · ${currency.name}`;
    byId.set(
      currency.currencyId,
      currency.isActive ? label : `${label} (inactive)`,
    );
  }
  for (const row of summary.data?.revenues ?? []) {
    if (!byId.has(row.currencyId)) byId.set(row.currencyId, row.currencyCode);
  }
  if (byId.size === 0) {
    if (directory.isPending) return { state: "loading" };
    if (directory.error) {
      return {
        message: isForbidden(directory.error)
          ? "You don't have permission to list currencies."
          : "Currencies could not be loaded.",
        state: "error",
      };
    }
  }
  const options = [...byId]
    .map(([value, label]) => ({ label, value }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return {
    options: keepSelected(options, selectedId, "Selected currency"),
    state: "ready",
  };
}

/** Directory metadata (code and minor-unit exponent) by currency id. */
export function currencyDirectoryById(
  currencies: readonly CurrencyResponse[] | undefined,
): ReadonlyMap<string, SubscriptionAnalyticsCurrency> {
  return new Map(
    (currencies ?? []).map((currency) => [
      currency.currencyId,
      {
        code: currency.currencyCode,
        minorUnitExponent: currency.minorUnitExponent,
      },
    ]),
  );
}

type TenantDirectoryRead = AnalyticsRead<readonly AdminTenant[]> &
  Readonly<{ hasMore?: boolean }>;

/** At most this many tenants are offered; others stay reachable by URL. */
export const ANALYTICS_TENANT_OPTION_LIMIT = 100;

/**
 * Tenant options from the admin tenant directory (`tenants.read`). The
 * directory hides soft-deleted tenants, so a selected id it does not list
 * stays selectable as "Selected tenant".
 */
export function mapTenantOptions(
  read: TenantDirectoryRead,
  selectedId: string,
): AdminOptionsState {
  if (read.isPending) return { state: "loading" };
  if (read.error || !read.data) {
    return {
      message: isForbidden(read.error)
        ? "You don't have permission to list tenants."
        : "Tenants could not be loaded.",
      state: "error",
    };
  }
  const options: AdminOption[] = read.data.map((tenant) => ({
    label: tenant.name,
    value: tenant.id,
  }));
  return {
    options: keepSelected(options, selectedId, "Selected tenant"),
    state: "ready",
  };
}

/** A selection missing from the options stays visible, never relabelled. */
function keepSelected(
  options: AdminOption[],
  selectedId: string,
  label: string,
): AdminOption[] {
  if (selectedId && !options.some((option) => option.value === selectedId)) {
    options.push({ label, value: selectedId });
  }
  return options;
}

/* ------------------------------------------------------------------------ */
/* Revenue selection                                                         */
/* ------------------------------------------------------------------------ */

type ReportedCurrency = Readonly<{
  id: string;
  code: string;
  /** From the currency directory; `undefined` when it is unavailable. */
  minorUnitExponent?: number | null;
}>;

/**
 * Which currency's revenue the screen shows.
 *
 * - `single`: the selected currency, or the only currency reported.
 * - `multiple`: several currencies and none selected; nothing is combined.
 * - `none`: no currency reported (or the selected one has no code yet).
 */
export type RevenueSelection =
  | Readonly<{ kind: "single"; currency: ReportedCurrency }>
  | Readonly<{ kind: "multiple"; currencies: readonly ReportedCurrency[] }>
  | Readonly<{ kind: "none"; currencyCode: string }>;

export function selectRevenueCurrency(
  reported: readonly Pick<
    SubscriptionAnalyticsRevenue,
    "currencyId" | "currencyCode"
  >[],
  selectedId: string,
  directory: ReadonlyMap<string, SubscriptionAnalyticsCurrency> = new Map(),
): RevenueSelection {
  const byId = new Map<string, string>();
  for (const row of reported) byId.set(row.currencyId, row.currencyCode);
  const currency = (id: string, code: string): ReportedCurrency => {
    const known = directory.get(id);
    return known
      ? { code, id, minorUnitExponent: known.minorUnitExponent }
      : { code, id };
  };
  if (selectedId) {
    const code = byId.get(selectedId) ?? directory.get(selectedId)?.code ?? "";
    return code
      ? { currency: currency(selectedId, code), kind: "single" }
      : { currencyCode: "", kind: "none" };
  }
  const currencies = [...byId]
    .map(([id, code]) => currency(id, code))
    .sort((a, b) => a.code.localeCompare(b.code));
  if (currencies.length === 1) {
    return { currency: currencies[0]!, kind: "single" };
  }
  if (currencies.length > 1) return { currencies, kind: "multiple" };
  return { currencyCode: "", kind: "none" };
}

/* ------------------------------------------------------------------------ */
/* Screen                                                                    */
/* ------------------------------------------------------------------------ */

export function mapSubscriptionAnalyticsState(
  reads: SubscriptionAnalyticsReads,
  filters: SubscriptionAnalyticsFilters,
  requestedRange: UtcDateRange,
  currencies: ReadonlyMap<string, SubscriptionAnalyticsCurrency> = new Map(),
  onDrillDown?: SubscriptionAnalyticsDrill,
): AnalyticsScreenState<SubscriptionAnalyticsModel> {
  const { summary } = reads;
  if (summary.isPending) return { state: "loading" };
  const forbidden = forbiddenDetailsFromError(summary.error, {
    path: SUMMARY_PATH,
  });
  if (forbidden) {
    return {
      permission: SUBSCRIPTION_ANALYTICS_PERMISSION,
      requestDetails: forbidden,
      state: "forbidden",
    };
  }
  if (summary.error || !summary.data) {
    return {
      message: subscriptionAnalyticsErrorMessage(summary.error),
      state: "error",
    };
  }

  const data = summary.data;
  const reportingRange = isoRange(data.from, data.to) ?? requestedRange;
  const timelineBuckets = reads.timeline.data?.buckets ?? [];
  const selection = selectRevenueCurrency(
    [...data.revenues, ...timelineBuckets.flatMap((bucket) => bucket.revenues)],
    filters.currency,
    currencies,
  );
  const linkBase = { owner: filters.owner, plan: filters.plan };
  const timeline = mapTimeline(reads.timeline, selection, reportingRange);
  // A figure opens its records only once it shows the current filters'
  // values: while a previous query's data is displayed, nothing drills down.
  const drillFor = <T>(read: AnalyticsRead<T>) =>
    onDrillDown && read.data && !read.error && !read.isPlaceholderData
      ? onDrillDown
      : undefined;
  const selections = timelineSelections(
    reads.timeline,
    reportingRange,
    drillFor(reads.timeline),
  );

  return {
    data: {
      activeSelection: selections.active,
      activeTrend: timeline.active,
      currencyRevenues:
        selection.kind === "multiple" && !summary.isPlaceholderData
          ? currencyRevenues(data.revenues, currencies)
          : undefined,
      lifecycleSelection: selections.lifecycle,
      lifecycleTrend: timeline.lifecycle,
      metrics: mapMetrics(
        data,
        selection,
        Boolean(summary.isPlaceholderData),
        reportingRange,
        drillFor(summary),
      ),
      mrrTrend: timeline.mrr,
      planBreakdown: mapPlans(
        reads.plans,
        linkBase,
        reportingRange,
        drillFor(reads.plans),
      ),
      refreshing: Object.values(reads).some((read) => read.isPlaceholderData),
      renewalPipeline: mapRenewalPipeline(reads.renewals),
      renewalSelection: selections.renewals,
      renewalTrend: timeline.renewals,
      reportedCurrencyCode:
        selection.kind === "single" ? selection.currency.code : "",
      reportedCurrencyExponent:
        selection.kind === "single"
          ? selection.currency.minorUnitExponent
          : undefined,
      reportingNotice: reportingNotice(reportingRange),
      reportingRange,
      statusBreakdown: mapStatuses(
        reads.statuses,
        reportingRange,
        drillFor(reads.statuses),
      ),
      subscriptionsHref: subscriptionsListHref(linkBase),
    },
    state: "ready",
  };
}

function reportingNotice(range: UtcDateRange): string {
  return `${formatUtcRange(range)}. Active, past-due and cancelling counts, MRR and ARR are at the end of the last day; new, churned and renewal counts cover the whole period. MRR normalizes yearly prices to a month and excludes complimentary allocations.`;
}

/* ------------------------------------------------------------------------ */
/* KPIs                                                                      */
/* ------------------------------------------------------------------------ */

const AT_PERIOD_END = "At period end";
const IN_PERIOD = "In period";

function mapMetrics(
  summary: SubscriptionAnalyticsSummaryResponse,
  selection: RevenueSelection,
  stale: boolean,
  range: UtcDateRange,
  drill: SubscriptionAnalyticsDrill | undefined,
): SubscriptionAnalyticsModel["metrics"] {
  const count = (value: number, context: string) =>
    withMetricContext(countMetric(value, "Not reported."), context);
  // Counts open their records; MRR, ARR and the renewal rate are
  // informational (a rate has no record set of its own).
  const records = (
    metric: SubscriptionAnalyticsMetric,
    selectLabel: string,
  ): Pick<
    SubscriptionAnalyticsModel["metrics"][number],
    "onSelect" | "selectLabel"
  > =>
    drill
      ? {
          onSelect: () => drill({ kind: "subscriptions", metric, range }),
          selectLabel,
        }
      : {};
  const revenue = revenueMetrics(summary.revenues, selection, stale);
  return [
    {
      id: "active",
      label: "Active subscriptions",
      metric: count(summary.activeSubscriptions, AT_PERIOD_END),
      ...records("Active", "List the active subscriptions"),
    },
    { id: "mrr", label: revenue.label("MRR"), metric: revenue.mrr },
    { id: "arr", label: revenue.label("ARR"), metric: revenue.arr },
    {
      id: "renewal-success",
      label: "Renewal success",
      metric: renewalSuccessMetric(summary),
    },
    {
      id: "new",
      label: "New",
      metric: count(summary.newSubscriptions, IN_PERIOD),
      ...records("New", "List the new subscriptions"),
    },
    {
      id: "churned",
      label: "Churned",
      metric: count(
        summary.churnedSubscriptions,
        "Ended without a replacement",
      ),
      ...records("Churned", "List the churned subscriptions"),
    },
    {
      id: "past-due",
      label: "Past due",
      metric: count(summary.pastDueSubscriptions, AT_PERIOD_END),
      ...records("PastDue", "List the past-due subscriptions"),
    },
    {
      id: "cancel-at-period-end",
      label: "Cancel at period end",
      metric: count(summary.cancelAtPeriodEndSubscriptions, AT_PERIOD_END),
      ...records(
        "CancelAtPeriodEnd",
        "List the subscriptions scheduled for cancellation",
      ),
    },
  ];
}

function revenueMetrics(
  revenues: readonly SubscriptionAnalyticsRevenue[],
  selection: RevenueSelection,
  stale: boolean,
): Readonly<{
  label: (name: string) => string;
  mrr: AdminMetric;
  arr: AdminMetric;
}> {
  if (stale) {
    // Previous filters' amounts are never shown under a new currency.
    const loading: AdminMetric = { state: "loading" };
    return { arr: loading, label: (name) => name, mrr: loading };
  }
  if (selection.kind === "multiple") {
    const codes = selection.currencies.map((currency) => currency.code);
    const reason = `Reported in ${codes.join(", ")}. Choose a currency; amounts are never combined.`;
    const metric: AdminMetric = { reason, state: "unavailable" };
    return { arr: metric, label: (name) => name, mrr: metric };
  }
  if (selection.kind === "none") {
    const metric: AdminMetric = {
      reason: "No recurring revenue for these filters.",
      state: "unavailable",
    };
    return { arr: metric, label: (name) => name, mrr: metric };
  }
  const { code, id, minorUnitExponent } = selection.currency;
  const row = revenues.find((item) => item.currencyId === id);
  if (!row) {
    const metric: AdminMetric = {
      reason: `No recurring revenue in ${code} at the end of this period.`,
      state: "unavailable",
    };
    return { arr: metric, label: (name) => `${name} (${code})`, mrr: metric };
  }
  return {
    arr: minorAmountMetric(row.arr, row.currencyCode, minorUnitExponent),
    label: (name) => `${name} (${row.currencyCode})`,
    mrr: minorAmountMetric(row.mrr, row.currencyCode, minorUnitExponent),
  };
}

function currencyRevenues(
  revenues: readonly SubscriptionAnalyticsRevenue[],
  directory: ReadonlyMap<string, SubscriptionAnalyticsCurrency>,
): SubscriptionCurrencyRevenue[] {
  return [...revenues]
    .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode))
    .map((row) => {
      const exponent = directory.get(row.currencyId)?.minorUnitExponent;
      return {
        arr: formatMinorAmount(row.arr, row.currencyCode, exponent),
        currencyCode: row.currencyCode,
        currencyId: row.currencyId,
        mrr: formatMinorAmount(row.mrr, row.currencyCode, exponent),
      };
    });
}

/**
 * The backend rate as reported. `null` means no renewal reached a terminal
 * outcome, so there is nothing to measure: "not available", never 0%. A
 * real 0 (every terminal renewal exhausted) is shown as 0%.
 */
function renewalSuccessMetric(
  summary: SubscriptionAnalyticsSummaryResponse,
): AdminMetric {
  if (summary.renewalSuccessRate === null) {
    return {
      reason: "No renewals completed in this period.",
      state: "unavailable",
    };
  }
  const rate = percentText(summary.renewalSuccessRate);
  if (!rate) return { reason: "Not reported.", state: "unavailable" };
  return {
    context: `${grouped(summary.successfulRenewals)} successful · ${grouped(summary.failedRenewals)} failed`,
    state: "ready",
    value: rate,
  };
}

function percentText(
  value: SubscriptionAnalyticsDecimal | null | undefined,
): string | null {
  // Checked first: Number(null) would turn "no data" into 0.
  if (value === null || value === undefined || value === "") return null;
  const rate = Number(value);
  return Number.isFinite(rate) && rate >= 0
    ? `${rate.toLocaleString("en-US", { maximumFractionDigits: 2 })}%`
    : null;
}

const groupedFormat = new Intl.NumberFormat("en-US");
const grouped = (value: number) => groupedFormat.format(value);

/* ------------------------------------------------------------------------ */
/* Charts                                                                    */
/* ------------------------------------------------------------------------ */

function readFailure<T>(
  read: AnalyticsRead<T>,
  what: string,
): { state: "loading" } | { state: "error"; message: string } | null {
  if (read.isPending) return { state: "loading" };
  if (read.error || !read.data) {
    return {
      message: subscriptionAnalyticsErrorMessage(read.error, what),
      state: "error",
    };
  }
  return null;
}

type TimelineCharts = Readonly<{
  active: AdminChartData;
  mrr: AdminChartData;
  lifecycle: AdminChartData;
  renewals: AdminChartData;
}>;

function mapTimeline(
  read: AnalyticsRead<SubscriptionAnalyticsTimelineResponse>,
  selection: RevenueSelection,
  range: UtcDateRange,
): TimelineCharts {
  const failure = readFailure(read, "Subscription history");
  if (failure) {
    return {
      active: failure,
      lifecycle: failure,
      mrr: failure,
      renewals: failure,
    };
  }
  const buckets = read.data?.buckets ?? [];
  if (buckets.length === 0) {
    const empty = {
      message: "No subscription activity was reported for this period.",
      state: "empty",
    } as const;
    return { active: empty, lifecycle: empty, mrr: empty, renewals: empty };
  }
  const interval = read.data?.interval ?? "Day";
  const per = String(interval).toLowerCase();
  const period = `${range.start} to ${range.end} (UTC)`;
  const categories = buckets.map((bucket) => periodLabel(bucket, interval));
  const values = (
    pick: (bucket: SubscriptionAnalyticsTimelineBucket) => unknown,
  ) => buckets.map((bucket) => numberOrNull(pick(bucket)));

  return {
    active: {
      categories,
      series: [
        {
          label: "Active",
          series: 1,
          values: values((bucket) => bucket.activeSubscriptions),
        },
      ],
      state: "ready",
      summary: `Active subscriptions at the end of each ${per}, ${period}.`,
    },
    lifecycle: {
      categories,
      series: [
        { label: "New", series: 1, values: values((b) => b.newSubscriptions) },
        {
          label: "Churned",
          series: 2,
          values: values((b) => b.churnedSubscriptions),
        },
      ],
      state: "ready",
      summary: `New and churned subscriptions per ${per}, ${period}.`,
    },
    mrr: mapMrrTrend(
      read.isPlaceholderData,
      buckets,
      categories,
      selection,
      per,
      period,
    ),
    renewals: {
      categories,
      series: [
        {
          label: "Successful",
          series: 1,
          values: values((b) => b.successfulRenewals),
        },
        { label: "Failed", series: 2, values: values((b) => b.failedRenewals) },
      ],
      state: "ready",
      summary: `Successful and failed renewals per ${per}, ${period}.`,
    },
  };
}

function mapMrrTrend(
  stale: boolean | undefined,
  buckets: readonly SubscriptionAnalyticsTimelineBucket[],
  categories: readonly string[],
  selection: RevenueSelection,
  per: string,
  period: string,
): AdminChartData {
  if (stale) return { state: "loading" };
  if (selection.kind === "multiple") {
    return {
      reason:
        "Choose a currency to see MRR over time; amounts are never combined across currencies.",
      state: "unavailable",
    };
  }
  if (selection.kind === "none") {
    return {
      message: "No recurring revenue was reported for this period.",
      state: "empty",
    };
  }
  const { code, id } = selection.currency;
  const rows = buckets.map((bucket) =>
    bucket.revenues.find((row) => row.currencyId === id),
  );
  if (rows.every((row) => row === undefined)) {
    return {
      message: `No recurring revenue in ${code} was reported for this period.`,
      state: "empty",
    };
  }
  return {
    categories,
    series: [
      {
        label: `MRR (${code})`,
        series: 1,
        values: rows.map((row) => (row ? numberOrNull(row.mrr) : null)),
      },
    ],
    state: "ready",
    summary: `Monthly recurring revenue in ${code} at the end of each ${per}, ${period}.`,
  };
}

function mapRenewalPipeline(
  read: AnalyticsRead<SubscriptionAnalyticsRenewalsResponse>,
): string | undefined {
  if (read.isPending) return undefined;
  if (read.error || !read.data) {
    return "Pending renewal counts could not be loaded.";
  }
  const data = read.data;
  return `Successful ${grouped(data.successfulRenewals)} · Failed ${grouped(data.failedRenewals)} · Pending ${grouped(data.pendingRenewals)} · Awaiting reconciliation ${grouped(data.awaitingReconciliationRenewals)} · Failed payment attempts ${grouped(data.failedPaymentAttempts)}`;
}

const PLAN_SERIES = [
  1, 4, 3, 2,
] as const satisfies readonly AdminDonutSegment["series"][];

function mapPlans(
  read: AnalyticsRead<SubscriptionAnalyticsPlansResponse>,
  linkBase: Readonly<{ owner: string; plan: string }>,
  range: UtcDateRange,
  drill: SubscriptionAnalyticsDrill | undefined,
): AdminDonutData {
  const failure = readFailure(read, "The plan breakdown");
  if (failure) return failure;
  const segments = (read.data?.plans ?? [])
    .filter((row) => row.subscriptionCount > 0)
    .map((row, index): AdminDonutSegment => ({
      ...(drill
        ? {
            // The records behind the segment: active at the end of the period.
            onSelect: () =>
              drill({
                kind: "subscriptions",
                metric: "Active",
                plan: { id: row.planId, name: row.planName },
                range,
              }),
            selectLabel: `list active ${row.planName} subscriptions`,
          }
        : {
            // Without the dialog, the list's current active subscriptions.
            href: subscriptionsListHref({
              owner: linkBase.owner,
              plan: row.planId,
              status: "Active",
            }),
            hrefLabel: `current active ${row.planName} subscriptions`,
          }),
      label: row.planName,
      series: PLAN_SERIES[index % PLAN_SERIES.length]!,
      share: percentText(row.percentage) ?? undefined,
      value: row.subscriptionCount,
    }));
  return {
    segments,
    state: "ready",
    summary: segments.length
      ? `Active subscriptions by plan at the end of the period: ${segments
          .map(
            (segment) =>
              `${segment.label} ${grouped(segment.value)}${segment.share ? ` (${segment.share})` : ""}`,
          )
          .join(", ")}.`
      : "No active subscriptions at the end of this period.",
  };
}

/**
 * Semantic colours for the backend's lifecycle statuses; a status this
 * screen does not know keeps a neutral colour and its backend name.
 */
const STATUS_COLORS: Readonly<Record<string, string>> = {
  Active: "var(--color-success)",
  Cancelled: "var(--color-danger)",
  Expired: "var(--color-warning)",
  Pending: "var(--color-chart-2)",
  Scheduled: "var(--color-info)",
};
const UNKNOWN_STATUS_COLOR = "var(--color-chart-axis)";

/**
 * Latest lifecycle status at the end of the period of every filtered
 * subscription, ended ones included. Counts and percentages are the
 * backend's; cancellation at period end is a flag, not a status, so those
 * subscriptions are counted under Active.
 */
function mapStatuses(
  read: AnalyticsRead<SubscriptionAnalyticsStatusesResponse>,
  range: UtcDateRange,
  drill: SubscriptionAnalyticsDrill | undefined,
): AdminDonutData {
  const failure = readFailure(read, "The status distribution");
  if (failure) return failure;
  const segments = (read.data?.statuses ?? [])
    .filter((row) => row.subscriptionCount > 0)
    .map((row, index): AdminDonutSegment => {
      const status = drillDownStatus(row.status);
      return {
        color: STATUS_COLORS[row.status] ?? UNKNOWN_STATUS_COLOR,
        label: statusLabel(row.status),
        series: PLAN_SERIES[index % PLAN_SERIES.length]!,
        share: percentText(row.percentage) ?? undefined,
        value: row.subscriptionCount,
        ...(drill && status
          ? {
              onSelect: () =>
                drill({
                  kind: "subscriptions",
                  metric: "Status",
                  range,
                  status,
                }),
              selectLabel: `list ${status.toLowerCase()} subscriptions`,
            }
          : {}),
      };
    });
  return {
    segments,
    state: "ready",
    summary: segments.length
      ? `Subscriptions by latest status at the end of the period: ${segments
          .map(
            (segment) =>
              `${segment.label} ${grouped(segment.value)}${segment.share ? ` (${segment.share})` : ""}`,
          )
          .join(", ")}.`
      : "No subscriptions match these filters.",
  };
}

/** "Active", or a backend status split into words ("PendingPayment" → "Pending payment"). */
function statusLabel(status: string): string {
  const words = status.replace(/([a-z])([A-Z])/g, "$1 $2");
  return `${words.charAt(0).toUpperCase()}${words.slice(1).toLowerCase()}`;
}

type TimelineSelections = Readonly<{
  active?: AdminChartSelection;
  lifecycle?: AdminChartSelection;
  renewals?: AdminChartSelection;
}>;

/**
 * Timeline drill-downs. A point or bar opens the records of its own bucket
 * (clamped to the reporting period, as the backend counts it); a legend
 * entry opens the series across the whole period.
 */
function timelineSelections(
  read: AnalyticsRead<SubscriptionAnalyticsTimelineResponse>,
  range: UtcDateRange,
  drill: SubscriptionAnalyticsDrill | undefined,
): TimelineSelections {
  const buckets = read.data?.buckets ?? [];
  if (!drill || buckets.length === 0) return {};
  const interval = read.data?.interval ?? "Day";
  const bucketAt = (index: number) => {
    const bucket = buckets[index];
    return bucket
      ? {
          period: periodLabel(bucket, interval),
          range: bucketRange(bucket, range),
        }
      : undefined;
  };
  return {
    active: {
      hint: "Select a point to list the subscriptions active at its end",
      label: "Active subscriptions by period",
      onSelect: (category, index) => {
        const bucket = category === null ? undefined : bucketAt(index);
        if (bucket)
          drill({ kind: "subscriptions", metric: "Active", ...bucket });
      },
      selected: null,
    },
    lifecycle: {
      hint: "Select a bar to list its subscriptions",
      label: "New and churned subscriptions by period",
      onSelectLegend: (series) => {
        const metric = lifecycleMetric(series);
        if (metric) drill({ kind: "subscriptions", metric, range });
      },
      onSelectSeries: (_category, series, index) => {
        const metric = lifecycleMetric(series);
        const bucket = bucketAt(index);
        if (metric && bucket)
          drill({ kind: "subscriptions", metric, ...bucket });
      },
      selected: null,
    },
    renewals: {
      hint: "Select a bar to list its renewals",
      label: "Renewals by period",
      onSelectLegend: (series) => {
        const outcome = renewalOutcome(series);
        if (outcome) drill({ kind: "renewals", outcome, range });
      },
      onSelectSeries: (_category, series, index) => {
        const outcome = renewalOutcome(series);
        const bucket = bucketAt(index);
        if (outcome && bucket) drill({ kind: "renewals", outcome, ...bucket });
      },
      selected: null,
    },
  };
}

function lifecycleMetric(series: string): "New" | "Churned" | undefined {
  return series === "New" || series === "Churned" ? series : undefined;
}

function renewalOutcome(series: string): "Successful" | "Failed" | undefined {
  return series === "Successful" || series === "Failed" ? series : undefined;
}

type FilterOptions = Readonly<{
  plans?: AdminOptionsState;
  tenants?: AdminOptionsState;
  currencies?: AdminOptionsState;
}>;

const OWNER_LABELS: Readonly<Record<string, string>> = {
  Stakeholder: "User",
  Tenant: "Tenant",
};

/** Display names of the active dashboard filters, for the records dialog. */
export function drillDownFilterLabels(
  filters: SubscriptionAnalyticsFilters,
  options: FilterOptions,
): DrillDownFilterLabels {
  const label = (state: AdminOptionsState | undefined, value: string) => {
    if (!value) return undefined;
    const found =
      state?.state === "ready"
        ? state.options.find((option) => option.value === value)?.label
        : undefined;
    return found ?? "Selected";
  };
  return {
    currency: label(options.currencies, filters.currency),
    owner: filters.owner ? OWNER_LABELS[filters.owner] : undefined,
    plan: label(options.plans, filters.plan),
    tenant: label(options.tenants, filters.tenant),
  };
}

/* ------------------------------------------------------------------------ */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------ */

function isForbidden(error: unknown): boolean {
  return isApiError(error) && error.status === 403;
}

function isoRange(from: unknown, to: unknown): UtcDateRange | null {
  return typeof from === "string" &&
    typeof to === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(to)
    ? { end: to, start: from }
    : null;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  timeZone: "UTC",
  year: "numeric",
});

/** The backend bucket's own start, labelled for its interval. */
function periodLabel(
  bucket: SubscriptionAnalyticsTimelineBucket,
  interval: string,
): string {
  const start = new Date(`${bucket.periodStart}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return bucket.periodStart;
  if (interval === "Year") return String(start.getUTCFullYear());
  if (interval === "Month") return monthYear.format(start);
  return dayMonth.format(start);
}

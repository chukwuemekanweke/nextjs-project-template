import {
  subscriptionAnalyticsStatuses,
  type SubscriptionAnalyticsMetric,
  type SubscriptionAnalyticsRenewalOutcome,
  type SubscriptionAnalyticsRenewalRecordsQuery,
  type SubscriptionAnalyticsStatusName,
  type SubscriptionAnalyticsSubscriptionsQuery,
  type SubscriptionAnalyticsTimelineBucket,
} from "@template/api-client/admin-subscription-analytics";
import { formatUtcRange, type UtcDateRange } from "@/components/admin-patterns";
import type { SubscriptionAnalyticsFilters } from "./subscription-analytics-model";
import { subscriptionAnalyticsQuery } from "./subscription-analytics-url";

/*
 * Drill-downs (CAF-FE-017): which records sit behind one figure. A
 * drill-down names the figure (metric, status, plan or renewal outcome) and
 * its UTC days; the dashboard's plan, owner, tenant and currency filters are
 * inherited unchanged. The backend selects the records with the reports'
 * own predicates, so nothing here re-implements a metric definition: this
 * module only describes the selection and builds the request.
 */

export type SubscriptionsDrillDown = Readonly<{
  kind: "subscriptions";
  metric: SubscriptionAnalyticsMetric;
  /** Required with `metric: "Status"`. */
  status?: SubscriptionAnalyticsStatusName;
  /** A plan segment of "Active by plan" (narrows `Active` to one plan). */
  plan?: Readonly<{ id: string; name: string }>;
  /** Inclusive UTC days: the reporting period, or one timeline bucket. */
  range: UtcDateRange;
  /** The bucket label when the drill-down comes from a timeline point. */
  period?: string;
}>;

export type RenewalsDrillDown = Readonly<{
  kind: "renewals";
  outcome: SubscriptionAnalyticsRenewalOutcome;
  range: UtcDateRange;
  period?: string;
}>;

export type SubscriptionAnalyticsDrillDown =
  SubscriptionsDrillDown | RenewalsDrillDown;

/** Display names of the dashboard filters the drill-down inherits. */
export type DrillDownFilterLabels = Readonly<{
  plan?: string;
  owner?: string;
  tenant?: string;
  currency?: string;
}>;

/** One line of the dialog's filter summary. */
export type DrillDownCriterion = Readonly<{
  label: string;
  value: string;
  /** Defines the figure (never removable); inherited filters are not. */
  defining: boolean;
}>;

/** Stable identity: a different drill-down resets the dialog's paging. */
export function drillDownKey(
  drillDown: SubscriptionAnalyticsDrillDown,
): string {
  return JSON.stringify(drillDown);
}

/** A backend status the drill-down endpoint accepts; others are not selectable. */
export function drillDownStatus(
  status: string,
): SubscriptionAnalyticsStatusName | undefined {
  return subscriptionAnalyticsStatuses.find((known) => known === status);
}

/** Lower-cased status for sentences ("expired"), as the backend names it. */
function statusText(status: string): string {
  return status.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
}

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
  year: "numeric",
});

/** "5 Dec 2026" from a `DateOnly` day. */
export function formatDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? day : DATE.format(date);
}

/** The figure's name, used as the dialog title. */
export function drillDownTitle(
  drillDown: SubscriptionAnalyticsDrillDown,
): string {
  if (drillDown.kind === "renewals") {
    return drillDown.outcome === "Successful"
      ? "Successful renewals"
      : "Failed renewals";
  }
  if (drillDown.plan) return `${drillDown.plan.name} plan subscriptions`;
  switch (drillDown.metric) {
    case "Active":
      return "Active subscriptions";
    case "New":
      return "New subscriptions";
    case "Churned":
      return "Churned subscriptions";
    case "PastDue":
      return "Past-due subscriptions";
    case "CancelAtPeriodEnd":
      return "Subscriptions scheduled for cancellation";
    case "Status": {
      const status = drillDown.status ?? "";
      return `${status.charAt(0).toUpperCase()}${statusText(status).slice(1)} subscriptions`;
    }
  }
}

/**
 * What the records are, in the backend's own definitions: snapshot figures
 * at the end of the last day, period figures across every day.
 */
export function drillDownDescription(
  drillDown: SubscriptionAnalyticsDrillDown,
): string {
  const end = formatDay(drillDown.range.end);
  const period = formatUtcRange(drillDown.range);
  if (drillDown.kind === "renewals") {
    return drillDown.outcome === "Successful"
      ? `Renewals paid during ${period}. Each row is one renewal event, so a subscription can appear more than once.`
      : `Renewals that used up every payment retry during ${period}. Each row is one renewal event; declines later recovered by a retry are not failures.`;
  }
  if (drillDown.plan) {
    return `${drillDown.plan.name} subscriptions active at the end of ${end} (UTC), as counted in Active by plan.`;
  }
  switch (drillDown.metric) {
    case "Active":
      return `Subscriptions active at the end of ${end} (UTC), including any that have ended since. Complimentary allocations are included.`;
    case "New":
      return `Subscriptions that first became active during ${period}.`;
    case "Churned":
      return `Subscriptions that ended during ${period} without another subscription on the same billing account taking over.`;
    case "PastDue":
      return `Subscriptions still active at the end of ${end} (UTC) whose latest paid period had already ended, so their renewal was outstanding.`;
    case "CancelAtPeriodEnd":
      return `Subscriptions active at the end of ${end} (UTC) whose cancellation at the end of the billing period had already been requested.`;
    case "Status":
      return `Subscriptions whose latest recorded status at the end of ${end} (UTC) was ${statusText(drillDown.status ?? "")}. Cancellation at period end is not a status, so those subscriptions are counted as active.`;
  }
}

/** The empty state for a zero-count figure. */
export function drillDownEmptyMessage(
  drillDown: SubscriptionAnalyticsDrillDown,
): string {
  if (drillDown.kind === "renewals") {
    return `No ${drillDown.outcome === "Successful" ? "successful" : "failed"} renewals match the selected filters.`;
  }
  if (drillDown.plan) {
    return `No active ${drillDown.plan.name} subscriptions match the selected filters.`;
  }
  switch (drillDown.metric) {
    case "Active":
      return "No active subscriptions match the selected filters.";
    case "New":
      return "No new subscriptions match the selected filters.";
    case "Churned":
      return "No churned subscriptions match the selected filters.";
    case "PastDue":
      return "No past-due subscriptions match the selected filters.";
    case "CancelAtPeriodEnd":
      return "No subscriptions scheduled for cancellation match the selected filters.";
    case "Status":
      return `No ${statusText(drillDown.status ?? "")} subscriptions match the selected filters.`;
  }
}

/** Whether the figure is a snapshot (end of the last day) or covers the period. */
function isSnapshot(drillDown: SubscriptionAnalyticsDrillDown): boolean {
  return (
    drillDown.kind === "subscriptions" &&
    drillDown.metric !== "New" &&
    drillDown.metric !== "Churned"
  );
}

/**
 * The filter summary: first the criteria that define the figure (shown,
 * never removable), then the dashboard filters it inherits.
 */
export function drillDownCriteria(
  drillDown: SubscriptionAnalyticsDrillDown,
  labels: DrillDownFilterLabels,
): DrillDownCriterion[] {
  const criteria: DrillDownCriterion[] = [];
  if (isSnapshot(drillDown)) {
    criteria.push({
      defining: true,
      label: "Snapshot",
      value: `End of ${formatDay(drillDown.range.end)} (UTC)`,
    });
  } else {
    criteria.push({
      defining: true,
      label: drillDown.period ? "Period" : "Dates",
      value: formatUtcRange(drillDown.range),
    });
  }
  if (drillDown.kind === "renewals") {
    criteria.push({
      defining: true,
      label: "Outcome",
      value: drillDown.outcome,
    });
  } else if (drillDown.metric === "Status") {
    criteria.push({
      defining: true,
      label: "Status",
      value: drillDown.status ?? "",
    });
  } else {
    criteria.push({
      defining: true,
      label: "Metric",
      value: drillDownTitle({ ...drillDown, plan: undefined }).replace(
        / subscriptions$/,
        "",
      ),
    });
  }
  if (drillDown.kind === "subscriptions" && drillDown.plan) {
    criteria.push({
      defining: true,
      label: "Plan",
      value: drillDown.plan.name,
    });
  } else {
    criteria.push({
      defining: false,
      label: "Plan",
      value: labels.plan ?? "All",
    });
  }
  criteria.push(
    { defining: false, label: "Owner", value: labels.owner ?? "All" },
    { defining: false, label: "Tenant", value: labels.tenant ?? "All" },
    { defining: false, label: "Currency", value: labels.currency ?? "All" },
  );
  return criteria;
}

/** The dashboard filters with the drill-down's days (and plan) applied. */
function baseQuery(
  drillDown: SubscriptionAnalyticsDrillDown,
  filters: SubscriptionAnalyticsFilters,
) {
  return {
    ...subscriptionAnalyticsQuery(filters),
    from: drillDown.range.start,
    to: drillDown.range.end,
    ...(drillDown.kind === "subscriptions" && drillDown.plan
      ? { planId: drillDown.plan.id }
      : {}),
  };
}

export function subscriptionsDrillDownQuery(
  drillDown: SubscriptionsDrillDown,
  filters: SubscriptionAnalyticsFilters,
): SubscriptionAnalyticsSubscriptionsQuery {
  return {
    ...baseQuery(drillDown, filters),
    metric: drillDown.metric,
    ...(drillDown.metric === "Status" ? { status: drillDown.status } : {}),
  };
}

export function renewalsDrillDownQuery(
  drillDown: RenewalsDrillDown,
  filters: SubscriptionAnalyticsFilters,
): SubscriptionAnalyticsRenewalRecordsQuery {
  return { ...baseQuery(drillDown, filters), outcome: drillDown.outcome };
}

/**
 * A timeline bucket's own days, clamped to the reporting period: the
 * backend aligns a week, month or year bucket to its calendar start, which
 * can fall before the first reported day, and already clamps its end. The
 * timeline counts the same clamped days, so the drill-down total matches
 * the bucket.
 */
export function bucketRange(
  bucket: Pick<
    SubscriptionAnalyticsTimelineBucket,
    "periodStart" | "periodEnd"
  >,
  reporting: UtcDateRange,
): UtcDateRange {
  return {
    end: bucket.periodEnd > reporting.end ? reporting.end : bucket.periodEnd,
    start:
      bucket.periodStart < reporting.start
        ? reporting.start
        : bucket.periodStart,
  };
}

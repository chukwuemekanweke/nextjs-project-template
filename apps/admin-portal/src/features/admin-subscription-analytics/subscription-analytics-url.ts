import {
  SUBSCRIPTION_ANALYTICS_MAX_RANGE_DAYS,
  subscriptionAnalyticsOwnerTypes,
  type SubscriptionAnalyticsInterval,
  type SubscriptionAnalyticsOwnerType,
  type SubscriptionAnalyticsQuery,
  type SubscriptionAnalyticsTimelineQuery,
} from "@template/api-client/admin-subscription-analytics";
import {
  isValidUtcDateRange,
  parseAdminRangePreset,
  resolveUtcRange,
  type UtcDateRange,
} from "@/components/admin-patterns";
import {
  DEFAULT_SUBSCRIPTION_FILTERS,
  subscriptionFiltersToSearchParams,
} from "../admin-subscriptions/subscriptions-model";
import {
  parseSubscriptionAnalyticsInterval,
  type SubscriptionAnalyticsFilters,
  type SubscriptionAnalyticsIntervalFilter,
} from "./subscription-analytics-model";

/*
 * URL state for `/analytics/subscriptions`: `range` (7d, 30d, 90d or
 * custom with `from`/`to`), `interval`, `plan`, `owner`, `tenant` and
 * `currencyId`.
 * `plan` and `owner` use the subscriptions list's names and values, so a
 * drill-down carries the same meaning. Days are inclusive UTC `DateOnly`
 * values sent to the analytics API unchanged. A value that does not parse
 * is dropped, never forwarded.
 */

type SearchParamsReader = Readonly<{ get(name: string): string | null }>;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMPTY_GUID = "00000000-0000-0000-0000-000000000000";
const DAY_MS = 86_400_000;

const BACKEND_INTERVAL = {
  day: "Day",
  month: "Month",
  week: "Week",
  year: "Year",
} as const satisfies Record<
  SubscriptionAnalyticsIntervalFilter,
  SubscriptionAnalyticsInterval
>;

/** A backend id: a non-empty GUID, or "". */
export function analyticsGuidOrEmpty(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  return GUID.test(trimmed) && trimmed !== EMPTY_GUID ? trimmed : "";
}

export function parseSubscriptionAnalyticsOwner(
  value: string | null | undefined,
): SubscriptionAnalyticsOwnerType | "" {
  return (
    subscriptionAnalyticsOwnerTypes.find((owner) => owner === value?.trim()) ??
    ""
  );
}

export function readSubscriptionAnalyticsFilters(
  params: SearchParamsReader,
  now = new Date(),
): SubscriptionAnalyticsFilters {
  const candidate = {
    end: params.get("to") ?? "",
    start: params.get("from") ?? "",
  };
  const customValid = isValidSubscriptionAnalyticsRange(candidate);
  const range =
    params.get("range") === "custom" && customValid
      ? "custom"
      : (parseAdminRangePreset(params.get("range")) ?? "30d");
  return {
    currency: analyticsGuidOrEmpty(params.get("currencyId")),
    customRange: customValid ? candidate : resolveUtcRange("30d", now),
    interval:
      parseSubscriptionAnalyticsInterval(params.get("interval")) ?? "day",
    owner: parseSubscriptionAnalyticsOwner(params.get("owner")),
    plan: analyticsGuidOrEmpty(params.get("plan")),
    range,
    tenant: analyticsGuidOrEmpty(params.get("tenant")),
  };
}

/** Only supported, valid values are written; defaults are omitted. */
export function serializeSubscriptionAnalyticsFilters(
  filters: SubscriptionAnalyticsFilters,
): string {
  const params = new URLSearchParams();
  const customValid =
    filters.range === "custom" &&
    isValidSubscriptionAnalyticsRange(filters.customRange);
  params.set(
    "range",
    customValid ? "custom" : filters.range === "custom" ? "30d" : filters.range,
  );
  if (customValid) {
    params.set("from", filters.customRange.start);
    params.set("to", filters.customRange.end);
  }
  const interval = parseSubscriptionAnalyticsInterval(filters.interval);
  if (interval && interval !== "day") params.set("interval", interval);
  const plan = analyticsGuidOrEmpty(filters.plan);
  if (plan) params.set("plan", plan);
  const owner = parseSubscriptionAnalyticsOwner(filters.owner);
  if (owner) params.set("owner", owner);
  const tenant = analyticsGuidOrEmpty(filters.tenant);
  if (tenant) params.set("tenant", tenant);
  const currency = analyticsGuidOrEmpty(filters.currency);
  if (currency) params.set("currencyId", currency);
  return params.toString();
}

export function selectedSubscriptionAnalyticsRange(
  filters: Pick<SubscriptionAnalyticsFilters, "customRange" | "range">,
  now = new Date(),
): UtcDateRange {
  return filters.range === "custom"
    ? filters.customRange
    : resolveUtcRange(filters.range, now);
}

/** Valid ISO days, ordered, and within the backend's maximum span. */
export function isValidSubscriptionAnalyticsRange(
  range: UtcDateRange,
): boolean {
  if (!isValidUtcDateRange(range)) return false;
  const days =
    (Date.parse(`${range.end}T00:00:00Z`) -
      Date.parse(`${range.start}T00:00:00Z`)) /
      DAY_MS +
    1;
  return days <= SUBSCRIPTION_ANALYTICS_MAX_RANGE_DAYS;
}

/** The request shared by every report; `from`/`to` stay `DateOnly`. */
export function subscriptionAnalyticsQuery(
  filters: SubscriptionAnalyticsFilters,
  now = new Date(),
): SubscriptionAnalyticsQuery {
  const range = selectedSubscriptionAnalyticsRange(filters, now);
  return {
    currencyId: analyticsGuidOrEmpty(filters.currency) || undefined,
    from: range.start,
    ownerType: parseSubscriptionAnalyticsOwner(filters.owner) || undefined,
    planId: analyticsGuidOrEmpty(filters.plan) || undefined,
    tenantId: analyticsGuidOrEmpty(filters.tenant) || undefined,
    to: range.end,
  };
}

export function subscriptionAnalyticsTimelineQuery(
  filters: SubscriptionAnalyticsFilters,
  now = new Date(),
): SubscriptionAnalyticsTimelineQuery {
  return {
    ...subscriptionAnalyticsQuery(filters, now),
    interval: BACKEND_INTERVAL[filters.interval],
  };
}

export type SubscriptionsListLink = Readonly<{
  plan?: string;
  owner?: string;
  /** Only `Active` is meaningful from analytics (current status). */
  status?: "Active";
}>;

/**
 * A `/subscriptions` link carrying only the filters that list supports
 * (`plan`, `owner`, `status`), written by the list's own serializer. The
 * list has no date, tenant, currency, past-due, cancel-at-period-end or
 * renewal-outcome filter, so those are never written.
 */
export function subscriptionsListHref(link: SubscriptionsListLink): string {
  const query = subscriptionFiltersToSearchParams({
    ...DEFAULT_SUBSCRIPTION_FILTERS,
    ownerType: parseSubscriptionAnalyticsOwner(link.owner),
    plan: analyticsGuidOrEmpty(link.plan),
    status: link.status ?? "",
  }).toString();
  return query ? `/subscriptions?${query}` : "/subscriptions";
}

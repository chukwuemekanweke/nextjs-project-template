import {
  SUBSCRIPTION_ANALYTICS_MAX_RANGE_DAYS,
  subscriptionAnalyticsIntervals,
  subscriptionAnalyticsOwnerTypes,
  type SubscriptionAnalyticsInterval,
  type SubscriptionAnalyticsOwnerType,
  type SubscriptionAnalyticsQuery,
  type SubscriptionAnalyticsReport,
} from "@template/api-client/admin-subscription-analytics";

/*
 * Validation for the admin subscription analytics BFF. Only the documented
 * filters are read, each checked against the backend validator's rules:
 * inclusive ISO `DateOnly` days (never timestamps), given together, ordered
 * and spanning at most 366 days; non-empty GUIDs; the exact owner-type and
 * interval names. Every other parameter is dropped, never forwarded.
 */

export const SUBSCRIPTION_ANALYTICS_REPORTS = [
  "summary",
  "timeline",
  "renewals",
  "plans",
  "statuses",
] as const satisfies readonly SubscriptionAnalyticsReport[];

export function isSubscriptionAnalyticsReport(
  value: string,
): value is SubscriptionAnalyticsReport {
  return (SUBSCRIPTION_ANALYTICS_REPORTS as readonly string[]).includes(value);
}

export type ParsedSubscriptionAnalyticsRequest =
  | Readonly<{
      ok: true;
      query: SubscriptionAnalyticsQuery;
      interval: SubscriptionAnalyticsInterval;
    }>
  | Readonly<{ ok: false; title: string }>;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMPTY_GUID = "00000000-0000-0000-0000-000000000000";
const DAY_MS = 86_400_000;

/** `interval` is read only for the timeline report. */
export function parseSubscriptionAnalyticsRequest(
  url: string,
  report: SubscriptionAnalyticsReport,
): ParsedSubscriptionAnalyticsRequest {
  const params = new URL(url).searchParams;
  const from = params.get("From") || undefined;
  const to = params.get("To") || undefined;
  if (!isValidRange(from, to)) {
    return {
      ok: false,
      title: `A valid UTC reporting range of at most ${SUBSCRIPTION_ANALYTICS_MAX_RANGE_DAYS} days is required.`,
    };
  }

  const planId = params.get("PlanId") || undefined;
  const tenantId = params.get("TenantId") || undefined;
  const currencyId = params.get("CurrencyId") || undefined;
  if (![planId, tenantId, currencyId].every(isOptionalNonEmptyGuid)) {
    return { ok: false, title: "Plan, tenant and currency must be valid ids." };
  }

  const ownerType = params.get("OwnerType") || undefined;
  if (
    ownerType &&
    !(subscriptionAnalyticsOwnerTypes as readonly string[]).includes(ownerType)
  ) {
    return { ok: false, title: "Owner type must be Stakeholder or Tenant." };
  }

  const interval =
    report === "timeline" ? params.get("Interval") || "Day" : "Day";
  if (
    !(subscriptionAnalyticsIntervals as readonly string[]).includes(interval)
  ) {
    return { ok: false, title: "Interval must be Day, Week, Month or Year." };
  }

  return {
    interval: interval as SubscriptionAnalyticsInterval,
    ok: true,
    query: {
      currencyId,
      from,
      ownerType: ownerType as SubscriptionAnalyticsOwnerType | undefined,
      planId,
      tenantId,
      to,
    },
  };
}

function isValidRange(from?: string, to?: string): boolean {
  if (!from && !to) return true;
  if (!from || !to || !isIsoDate(from) || !isIsoDate(to) || from > to) {
    return false;
  }
  const days =
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS +
    1;
  return days <= SUBSCRIPTION_ANALYTICS_MAX_RANGE_DAYS;
}

function isOptionalNonEmptyGuid(value: string | undefined): boolean {
  return value === undefined || (GUID.test(value) && value !== EMPTY_GUID);
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

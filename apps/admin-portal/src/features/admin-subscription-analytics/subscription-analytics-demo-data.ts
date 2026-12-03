import {
  compactMoneyMetric,
  countMetric,
  formatUtcRange,
  type AdminOption,
} from "@/components/admin-patterns";
import {
  DEMO_REPORTING_END,
  demoBuckets,
  demoDailyValue,
  demoDays,
  demoRange,
  sumDays,
} from "../admin-demo-shared/demo-calendar";
import { DEMO_CURRENCY, demoPlans } from "../admin-demo-shared/demo-seed";
import type {
  SubscriptionAnalyticsFilters,
  SubscriptionAnalyticsModel,
} from "./subscription-analytics-model";

/*
 * SAMPLE DATA for the published subscription analytics demo
 * (`/analytics/subscriptions`) until CAF-FE-017 maps the admin read into
 * the same model. Figures derive deterministically from the filters over
 * the fixed demo window, using the shared sample plans and prices.
 */

export const DEFAULT_SUBSCRIPTION_ANALYTICS_DEMO_FILTERS: SubscriptionAnalyticsFilters =
  { currency: DEMO_CURRENCY, owner: "", plan: "", range: "30d" };

/** Active subscriptions at the end of the window, by plan and owner type. */
const activeAtEnd: Readonly<
  Record<string, Readonly<{ Stakeholder: number; Tenant: number }>>
> = {
  "demo-plan-basic": { Stakeholder: 431, Tenant: 81 },
  "demo-plan-premium": { Stakeholder: 122, Tenant: 72 },
  "demo-plan-standard": { Stakeholder: 377, Tenant: 121 },
};

const activePlans = demoPlans.filter((plan) => plan.isActive);

export const subscriptionAnalyticsDemoPlanOptions: readonly AdminOption[] =
  activePlans.map((plan) => ({ label: plan.name, value: plan.id }));
export const subscriptionAnalyticsDemoOwnerOptions: readonly AdminOption[] = [
  { label: "User", value: "Stakeholder" },
  { label: "Tenant", value: "Tenant" },
];
export const subscriptionAnalyticsDemoCurrencyOptions: readonly AdminOption[] =
  [{ label: DEMO_CURRENCY, value: DEMO_CURRENCY }];

type Segment = Readonly<{
  key: string;
  planId: string;
  monthlyPrice: number;
  active: number;
}>;

function segments(filters: SubscriptionAnalyticsFilters): Segment[] {
  return activePlans
    .filter((plan) => !filters.plan || plan.id === filters.plan)
    .flatMap((plan) =>
      (["Stakeholder", "Tenant"] as const)
        .filter((owner) => !filters.owner || owner === filters.owner)
        .map((owner) => ({
          active: activeAtEnd[plan.id]?.[owner] ?? 0,
          key: `${plan.id}:${owner}`,
          monthlyPrice: plan.monthlyPrice,
          planId: plan.id,
        })),
    );
}

const newOn = (segment: Segment, day: string) =>
  demoDailyValue(`subs:new:${segment.key}`, day, segment.active * 0.011, 0.4);
const cancelledOn = (segment: Segment, day: string) =>
  demoDailyValue(
    `subs:cancel:${segment.key}`,
    day,
    segment.active * 0.004,
    0.5,
  );
const renewalsOn = (segment: Segment, day: string) =>
  demoDailyValue(`subs:renew:${segment.key}`, day, segment.active / 30, 0.3);
const failedRenewalsOn = (segment: Segment, day: string) =>
  Math.round(renewalsOn(segment, day) * 0.05);

/** Active count at the end of `day`: the end figure minus later net growth. */
function activeOn(segment: Segment, day: string, laterDays: string[]): number {
  const later = laterDays.filter((candidate) => candidate > day);
  const net = sumDays(
    later,
    (candidate) => newOn(segment, candidate) - cancelledOn(segment, candidate),
  );
  return Math.max(0, segment.active - net);
}

/** The sample model for `filters` (deterministic). */
export function subscriptionAnalyticsDemoModel(
  filters: SubscriptionAnalyticsFilters,
): SubscriptionAnalyticsModel {
  const range = demoRange(filters.range);
  const days = demoDays(range);
  const buckets = demoBuckets(days, filters.range === "7d" ? "day" : "week");
  const selected = segments(filters);
  const sum = (value: (segment: Segment) => number) =>
    selected.reduce((total, segment) => total + value(segment), 0);

  const active = sum((segment) => segment.active);
  const mrr = sum((segment) => segment.active * segment.monthlyPrice);
  const newCount = sum((segment) =>
    sumDays(days, (day) => newOn(segment, day)),
  );
  const cancelled = sum((segment) =>
    sumDays(days, (day) => cancelledOn(segment, day)),
  );
  const renewals = sum((segment) =>
    sumDays(days, (day) => renewalsOn(segment, day)),
  );
  const failedRenewals = sum((segment) =>
    sumDays(days, (day) => failedRenewalsOn(segment, day)),
  );
  const renewalRate =
    renewals > 0
      ? `${(((renewals - failedRenewals) / renewals) * 100).toFixed(1)}%`
      : "0.0%";

  const bucketEnd = (bucket: (typeof buckets)[number]) => bucket.days.at(-1)!;
  const bucketSum = (value: (segment: Segment, day: string) => number) =>
    buckets.map((bucket) =>
      sum((segment) => sumDays(bucket.days, (day) => value(segment, day))),
    );
  const period = formatUtcRange(range);

  return {
    lifecycleTrend: {
      categories: buckets.map((bucket) => bucket.label),
      series: [
        { label: "New", series: 1, values: bucketSum(newOn) },
        { label: "Cancelled", series: 2, values: bucketSum(cancelledOn) },
      ],
      state: "ready",
      summary: `Sample data: new and cancelled subscriptions, ${period}.`,
    },
    metrics: [
      {
        id: "active",
        label: "Active subscriptions",
        metric: countMetric(active),
      },
      {
        id: "mrr",
        label: `MRR (${DEMO_CURRENCY})`,
        metric: compactMoneyMetric(mrr, DEMO_CURRENCY),
      },
      {
        id: "arr",
        label: `ARR (${DEMO_CURRENCY})`,
        metric: compactMoneyMetric(mrr * 12, DEMO_CURRENCY),
      },
      {
        id: "renewal-success",
        label: "Renewal success",
        metric: { state: "ready", value: renewalRate },
      },
      { id: "new", label: "New", metric: countMetric(newCount) },
      {
        id: "cancelled",
        label: "Cancelled / churned",
        metric: countMetric(cancelled),
      },
      {
        id: "past-due",
        label: "Past due",
        metric: countMetric(Math.round(active * 0.019)),
      },
      {
        id: "cancel-at-period-end",
        label: "Cancel at period end",
        metric: countMetric(Math.round(active * 0.034)),
      },
    ],
    mrrTrend: {
      categories: buckets.map((bucket) => bucket.label),
      series: [
        {
          label: "MRR",
          series: 1,
          values: buckets.map((bucket) =>
            sum(
              (segment) =>
                activeOn(segment, bucketEnd(bucket), days) *
                segment.monthlyPrice,
            ),
          ),
        },
      ],
      state: "ready",
      summary: `Sample data: monthly recurring revenue in ${DEMO_CURRENCY} at the end of each period, ${period}.`,
    },
    planBreakdown: {
      segments: activePlans
        .filter((plan) => !filters.plan || plan.id === filters.plan)
        .map((plan, index) => ({
          label: plan.name,
          series: ([1, 4, 3] as const)[index % 3]!,
          value: selected
            .filter((segment) => segment.planId === plan.id)
            .reduce((total, segment) => total + segment.active, 0),
        })),
      state: "ready",
      summary: `Sample data: active subscriptions by plan on ${DEMO_REPORTING_END}.`,
    },
    renewalTrend: {
      categories: buckets.map((bucket) => bucket.label),
      series: [
        {
          label: "Successful",
          series: 1,
          values: buckets.map((bucket) =>
            sum((segment) =>
              sumDays(
                bucket.days,
                (day) =>
                  renewalsOn(segment, day) - failedRenewalsOn(segment, day),
              ),
            ),
          ),
        },
        { label: "Failed", series: 2, values: bucketSum(failedRenewalsOn) },
      ],
      state: "ready",
      summary: `Sample data: successful and failed renewals, ${period}.`,
    },
    reportedCurrencyCode: DEMO_CURRENCY,
    reportingRange: range,
  };
}

/** Sample failed renewals over the last 7 days of the window, all plans. */
export function subscriptionDemoFailedRenewals7d(): number {
  const days = demoDays(demoRange("7d"));
  return segments(DEFAULT_SUBSCRIPTION_ANALYTICS_DEMO_FILTERS).reduce(
    (total, segment) =>
      total + sumDays(days, (day) => failedRenewalsOn(segment, day)),
    0,
  );
}

import {
  compactMoneyMetric,
  countMetric,
  type AdminMetric,
} from "@/components/admin-patterns";
import {
  demoDailyValue,
  demoDays,
  demoRange,
  sumDays,
} from "@/features/admin-demo-shared/demo-calendar";
import {
  DEMO_CURRENCY,
  demoPlans,
} from "@/features/admin-demo-shared/demo-seed";

/*
 * SAMPLE subscription figures for the operations overview demo only (until
 * CAF-FE-021). `/analytics/subscriptions` is live (CAF-FE-017) and never
 * imports this module. Figures derive deterministically from the range over
 * the fixed demo window, using the shared sample plans and prices.
 */

type DemoSubscriptionMetric = Readonly<{
  id: string;
  label: string;
  metric: AdminMetric;
}>;

/** Active subscriptions at the end of the window, by plan and owner type. */
const activeAtEnd: Readonly<
  Record<string, Readonly<{ Stakeholder: number; Tenant: number }>>
> = {
  "demo-plan-basic": { Stakeholder: 431, Tenant: 81 },
  "demo-plan-premium": { Stakeholder: 122, Tenant: 72 },
  "demo-plan-standard": { Stakeholder: 377, Tenant: 121 },
};

type Segment = Readonly<{ key: string; monthlyPrice: number; active: number }>;

const segments: readonly Segment[] = demoPlans
  .filter((plan) => plan.isActive)
  .flatMap((plan) =>
    (["Stakeholder", "Tenant"] as const).map((owner) => ({
      active: activeAtEnd[plan.id]?.[owner] ?? 0,
      key: `${plan.id}:${owner}`,
      monthlyPrice: plan.monthlyPrice,
    })),
  );

const renewalsOn = (segment: Segment, day: string) =>
  demoDailyValue(`subs:renew:${segment.key}`, day, segment.active / 30, 0.3);
const failedRenewalsOn = (segment: Segment, day: string) =>
  Math.round(renewalsOn(segment, day) * 0.05);

const sum = (value: (segment: Segment) => number) =>
  segments.reduce((total, segment) => total + value(segment), 0);

/** Sample subscription KPIs at the end of the demo window (deterministic). */
export function subscriptionDemoMetrics(): readonly DemoSubscriptionMetric[] {
  const active = sum((segment) => segment.active);
  const mrr = sum((segment) => segment.active * segment.monthlyPrice);
  return [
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
      id: "past-due",
      label: "Past due",
      metric: countMetric(Math.round(active * 0.019)),
    },
    {
      id: "cancel-at-period-end",
      label: "Cancel at period end",
      metric: countMetric(Math.round(active * 0.034)),
    },
  ];
}

/** Sample failed renewals over the last 7 days of the window, all plans. */
export function subscriptionDemoFailedRenewals7d(): number {
  const days = demoDays(demoRange("7d"));
  return sum((segment) =>
    sumDays(days, (day) => failedRenewalsOn(segment, day)),
  );
}

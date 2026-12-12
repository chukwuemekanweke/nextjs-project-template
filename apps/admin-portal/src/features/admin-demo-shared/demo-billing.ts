import { demoDay } from "./demo-calendar";
import {
  DEMO_CURRENCY,
  demoPaymentProviders,
  demoPlans,
  demoTenants,
  demoUsers,
  findDemoPlan,
  type DemoPlan,
} from "./demo-seed";

/*
 * Shared sample subscriptions and their billing payments. The subscriptions
 * demo presents them as subscriptions; the invoices demo issues one sample
 * invoice per payment, so a sample invoice always names an existing sample
 * subscription, customer, plan and provider. Dates are relative to the
 * fixed demo window (`demoDay`), never the clock.
 */

export type DemoSubscriptionStatus =
  "Active" | "PastDue" | "Cancelled" | "Expired" | "Scheduled" | "Pending";

export type DemoBillingPayment = Readonly<{
  id: string;
  subscriptionId: string;
  /** 1-based sequence within the subscription. */
  sequence: number;
  day: string;
  kind: "Purchase" | "Renewal";
  status: "Succeeded" | "Failed";
  /** Actual amount of `currencyCode`. */
  amount: number;
  currencyCode: string;
  providerId: string;
  reference: string;
}>;

export type DemoSubscription = Readonly<{
  id: string;
  number: string;
  ownerType: "Stakeholder" | "Tenant";
  /** Set for user (`Stakeholder`) subscriptions only. */
  userId: string | null;
  tenantId: string;
  plan: DemoPlan;
  interval: "Monthly" | "Yearly";
  status: DemoSubscriptionStatus;
  cancelAtPeriodEnd: boolean;
  autoRenew: boolean;
  startedDay: string;
  periodStartDay: string;
  periodEndDay: string;
  nextBillingDay: string | null;
  source: "purchase" | "allocation";
  providerId: string | null;
  fulfillment: "Fulfilled" | "Pending";
  payments: readonly DemoBillingPayment[];
}>;

const STATUS_PATTERN: readonly Readonly<{
  status: DemoSubscriptionStatus;
  cancelAtPeriodEnd?: boolean;
  allocation?: boolean;
}>[] = [
  { status: "Active" },
  { status: "Active" },
  { cancelAtPeriodEnd: true, status: "Active" },
  { status: "PastDue" },
  { status: "Active" },
  { status: "Cancelled" },
  { status: "Active" },
  { status: "Expired" },
  { status: "Active" },
  { allocation: true, status: "Scheduled" },
  { allocation: true, status: "Active" },
  { status: "Pending" },
];

const SUBSCRIPTION_COUNT = 24;
const activePlans = demoPlans.filter((plan) => plan.isActive);

function buildSubscription(index: number): DemoSubscription {
  const number = String(index + 1).padStart(3, "0");
  const id = `demo-subscription-${number}`;
  const pattern = STATUS_PATTERN[index % STATUS_PATTERN.length]!;
  const ownerType = index % 4 === 3 ? "Tenant" : "Stakeholder";
  const user = demoUsers[index % demoUsers.length]!;
  const tenantId =
    ownerType === "Tenant"
      ? demoTenants[index % demoTenants.length]!.id
      : user.tenantId;
  const plan =
    pattern.status === "Expired"
      ? findDemoPlan("demo-plan-legacy-starter")!
      : activePlans[index % activePlans.length]!;
  const interval = index % 5 === 4 ? "Yearly" : "Monthly";
  const length = interval === "Yearly" ? 365 : 30;
  const periods = interval === "Yearly" ? 1 : 1 + ((index * 7) % 9);
  const anchor = (index * 5) % 27;
  const allocation = Boolean(pattern.allocation);
  const provider = demoPaymentProviders[index % demoPaymentProviders.length]!;
  const ended = pattern.status === "Cancelled" || pattern.status === "Expired";

  let periodStartDay: string;
  let periodEndDay: string;
  let startedDay: string;
  if (pattern.status === "Scheduled") {
    periodStartDay = demoDay(-(3 + (index % 9)));
    periodEndDay = demoDay(-(3 + (index % 9)) - length);
    startedDay = periodStartDay;
  } else if (ended) {
    // The last period ended `anchor + 1` days before the window end.
    periodEndDay = demoDay(anchor + 1);
    periodStartDay = demoDay(anchor + 1 + length);
    startedDay = demoDay(anchor + 1 + length * periods);
  } else {
    periodStartDay = demoDay(anchor);
    periodEndDay = demoDay(anchor - length);
    startedDay = demoDay(anchor + length * (periods - 1));
  }

  const payments: DemoBillingPayment[] = [];
  if (!allocation && pattern.status !== "Scheduled") {
    const firstOffset = ended
      ? anchor + 1 + length * periods
      : anchor + length * (periods - 1);
    for (let sequence = 1; sequence <= periods; sequence += 1) {
      const last = sequence === periods;
      payments.push({
        amount: interval === "Yearly" ? plan.yearlyPrice : plan.monthlyPrice,
        currencyCode: DEMO_CURRENCY,
        day: demoDay(firstOffset - length * (sequence - 1)),
        id: `demo-payment-${number}-${String(sequence).padStart(2, "0")}`,
        kind: sequence === 1 ? "Purchase" : "Renewal",
        providerId: provider.id,
        reference: `DEMO-PAY-${number}-${String(sequence).padStart(2, "0")}`,
        sequence,
        status: last && pattern.status === "PastDue" ? "Failed" : "Succeeded",
        subscriptionId: id,
      });
    }
  }

  const renewing =
    !ended &&
    pattern.status !== "Scheduled" &&
    !pattern.cancelAtPeriodEnd &&
    index % 6 !== 5;

  return {
    autoRenew: renewing,
    cancelAtPeriodEnd: Boolean(pattern.cancelAtPeriodEnd),
    fulfillment: pattern.status === "Pending" ? "Pending" : "Fulfilled",
    id,
    interval,
    nextBillingDay: renewing ? periodEndDay : null,
    number,
    ownerType,
    payments,
    periodEndDay,
    periodStartDay,
    plan,
    providerId: allocation ? null : provider.id,
    source: allocation ? "allocation" : "purchase",
    startedDay,
    status: pattern.status,
    tenantId,
    userId: ownerType === "Stakeholder" ? user.id : null,
  };
}

/** Every sample subscription, newest number last. */
export const demoSubscriptions: readonly DemoSubscription[] = Array.from(
  { length: SUBSCRIPTION_COUNT },
  (_, index) => buildSubscription(index),
);

export function findDemoSubscription(
  subscriptionId: string,
): DemoSubscription | undefined {
  return demoSubscriptions.find(
    (subscription) => subscription.id === subscriptionId,
  );
}

/** Every sample billing payment across subscriptions, newest first. */
export const demoBillingPayments: readonly DemoBillingPayment[] =
  demoSubscriptions
    .flatMap((subscription) => subscription.payments)
    .sort((a, b) => b.day.localeCompare(a.day) || a.id.localeCompare(b.id));

import type {
  AdminDetailState,
  AdminOption,
} from "@/components/admin-patterns";
import {
  demoSubscriptions,
  findDemoSubscription,
  type DemoSubscription,
} from "../admin-demo-shared/demo-billing";
import { matchesDemoQuery } from "../admin-demo-shared/demo-list";
import {
  DEMO_CURRENCY,
  demoPlans,
  demoProviders,
  demoTenantName,
  demoTenants,
  demoUsers,
  findDemoUser,
} from "../admin-demo-shared/demo-seed";
import type { BillingTimelineEvent } from "../admin-billing-shared/billing-sections";
import type {
  AdminSubscriptionDetail,
  AdminSubscriptionFilters,
  AdminSubscriptionRow,
} from "./subscriptions-model";

/*
 * SAMPLE DATA for the published subscriptions demo (`/subscriptions`,
 * `/subscriptions/[subscriptionId]`, `/subscriptions/allocate`) until
 * CAF-FE-015/016 integrate the admin subscription and allocation APIs. Rows
 * and details come from the shared sample subscriptions, so each row opens
 * its own detail and invoices reference the same records.
 */

const at = (day: string, time = "00:00") => `${day}T${time}:00Z`;

function owner(subscription: DemoSubscription) {
  if (subscription.ownerType === "Tenant") {
    return {
      displayName: demoTenantName(subscription.tenantId),
      id: subscription.tenantId,
      secondary: null,
    };
  }
  const user = findDemoUser(subscription.userId ?? "");
  return {
    displayName: user?.displayName ?? null,
    id: user?.id ?? null,
    secondary: user?.email ?? null,
  };
}

function toRow(subscription: DemoSubscription): AdminSubscriptionRow {
  const subscriptionOwner = owner(subscription);
  return {
    autoRenew: subscription.autoRenew,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    currentPeriodEndUtc: at(subscription.periodEndDay),
    id: subscription.id,
    lifecycleStatus: subscription.status,
    nextBillingAtUtc: subscription.nextBillingDay
      ? at(subscription.nextBillingDay)
      : null,
    ownerDisplayName: subscriptionOwner.displayName,
    ownerId: subscriptionOwner.id,
    ownerSecondary: subscriptionOwner.secondary,
    ownerType: subscription.ownerType,
    planCode: subscription.plan.code,
    planName: subscription.plan.name,
    tenantName: demoTenantName(subscription.tenantId),
  };
}

export const subscriptionsDemoRows: readonly AdminSubscriptionRow[] =
  demoSubscriptions.map(toRow);

/** Plans to filter by (inactive included, as an admin plans read would). */
export const subscriptionsDemoPlanOptions: readonly AdminOption[] =
  demoPlans.map((plan) => ({ label: plan.name, value: plan.code }));

/** Local filtering of the sample rows (search, status, plan, owner, renewal). */
export function filterDemoSubscriptions(
  filters: AdminSubscriptionFilters,
): AdminSubscriptionRow[] {
  return subscriptionsDemoRows.filter(
    (row) =>
      matchesDemoQuery(
        filters.query,
        row.ownerDisplayName,
        row.ownerSecondary,
        row.tenantName,
        row.planName,
        row.id,
      ) &&
      (!filters.status || row.lifecycleStatus === filters.status) &&
      (!filters.plan || row.planCode === filters.plan) &&
      (!filters.ownerType || row.ownerType === filters.ownerType) &&
      (!filters.renewal ||
        (filters.renewal === "on"
          ? row.autoRenew === true
          : row.autoRenew === false)),
  );
}

function history(subscription: DemoSubscription): BillingTimelineEvent[] {
  const events: BillingTimelineEvent[] = [];
  const started =
    subscription.source === "allocation"
      ? "Allocated by an administrator"
      : "Activated after payment";
  if (subscription.status === "Scheduled") {
    events.push({
      atUtc: at(subscription.startedDay),
      id: "scheduled",
      label: "Scheduled to start",
      source: "Admin allocation",
    });
    return events;
  }
  events.push({
    atUtc: at(subscription.startedDay, "08:30"),
    id: "started",
    label: subscription.status === "Pending" ? "Payment received" : started,
    source:
      subscription.source === "allocation"
        ? "Admin allocation"
        : "Provider webhook",
  });
  for (const payment of subscription.payments.slice(1)) {
    events.push({
      atUtc: at(payment.day, "06:00"),
      id: `renewal-${payment.sequence}`,
      label: payment.status === "Failed" ? "Renewal payment failed" : "Renewed",
      source: "System",
    });
  }
  if (subscription.status === "PastDue") {
    events.push({
      atUtc: at(subscription.periodStartDay, "06:05"),
      id: "past-due",
      label: "Marked past due",
      source: "System",
    });
  }
  if (subscription.cancelAtPeriodEnd) {
    events.push({
      atUtc: at(subscription.periodStartDay, "11:20"),
      id: "cancel-requested",
      label: "Cancellation at period end requested",
      source: "Customer",
    });
  }
  if (subscription.status === "Cancelled") {
    events.push({
      atUtc: at(subscription.periodEndDay, "00:00"),
      id: "cancelled",
      label: "Cancelled",
      source: "Customer",
    });
  }
  if (subscription.status === "Expired") {
    events.push({
      atUtc: at(subscription.periodEndDay, "00:00"),
      id: "expired",
      label: "Expired without renewal",
      source: "System",
    });
  }
  return events.reverse();
}

function toDetail(subscription: DemoSubscription): AdminSubscriptionDetail {
  const succeeded = subscription.payments.filter(
    (payment) => payment.status === "Succeeded",
  );
  const provider = demoProviders.find(
    (candidate) => candidate.id === subscription.providerId,
  );
  return {
    ...toRow(subscription),
    billingInterval: subscription.interval,
    currencyCode: DEMO_CURRENCY,
    currentPeriodStartUtc: at(subscription.periodStartDay),
    fulfillmentStatus: subscription.fulfillment,
    lifetimePaid: {
      amount: succeeded.reduce((sum, payment) => sum + payment.amountMinor, 0),
      currencyCode: DEMO_CURRENCY,
      paymentCount: succeeded.length,
    },
    payments: [...subscription.payments].reverse().map((payment) => ({
      amount: payment.amountMinor,
      createdAtUtc: at(payment.day, "06:00"),
      currencyCode: payment.currencyCode,
      id: payment.id,
      kind: payment.kind,
      merchantReference: payment.reference,
      paymentStatus: payment.status,
    })),
    planPrice:
      subscription.interval === "Yearly"
        ? subscription.plan.yearlyPrice
        : subscription.plan.monthlyPrice,
    savedPaymentMethod:
      subscription.source === "purchase" ? "Sample card ending 4242" : null,
    source:
      subscription.source === "allocation"
        ? { kind: "allocation" }
        : { kind: "purchase", providerName: provider?.name ?? null },
    startedAtUtc: at(subscription.startedDay),
    statusHistory: history(subscription),
  };
}

/** The sample detail for an id, or `notFound` for anything else. */
export function subscriptionDetailDemoState(
  subscriptionId: string,
): AdminDetailState<AdminSubscriptionDetail> {
  const subscription = findDemoSubscription(subscriptionId);
  return subscription
    ? { record: toDetail(subscription), state: "ready" }
    : { state: "notFound" };
}

/* Allocation options -------------------------------------------------- */

export const allocationDemoTenantOptions: readonly AdminOption[] =
  demoTenants.map((tenant) => ({ label: tenant.name, value: tenant.id }));

export const allocationDemoPlanOptions: readonly AdminOption[] = demoPlans
  .filter((plan) => plan.isActive)
  .map((plan) => ({ label: plan.name, value: plan.id }));

export const allocationDemoDurationOptions: readonly AdminOption[] = [
  { label: "1 month", value: "P1M" },
  { label: "3 months", value: "P3M" },
  { label: "6 months", value: "P6M" },
  { label: "12 months", value: "P12M" },
];

/** Sample users in a sample tenant matching `query` (name or email). */
export function allocationDemoUserResults(
  tenantId: string,
  query: string,
): AdminOption[] {
  return demoUsers
    .filter(
      (user) =>
        user.tenantId === tenantId &&
        matchesDemoQuery(query, user.displayName, user.email),
    )
    .map((user) => ({
      label: `${user.displayName} · ${user.email}`,
      value: user.id,
    }));
}

import {
  adminSubscriptionReasonMaxLength,
  adminSubscriptionStatuses,
  type AdminBillingAccountOwnerType,
  type AdminSubscriptionStatus,
} from "@template/api-client/admin-subscriptions";
import type { StatusPresentation } from "../admin-billing-shared/billing-model";
import type { BillingTimelineEvent } from "../admin-billing-shared/billing-sections";

/*
 * Admin subscriptions view model (ADM-SUBSCRIPTIONS,
 * ADM-SUBSCRIPTION-DETAIL), backed by `api/v1/admin/subscriptions`
 * (CAF-FE-015). Owner and tenant come only from the backend and are never
 * derived from each other. Money is actual decimal currency amounts as
 * returned and is never summed or rescaled here; a figure the backend does not report is
 * `null` and renders "Not available", never zero.
 */

export type AdminSubscriptionRow = Readonly<{
  id: string;
  tenantId: string;
  /** `Tenant` or `Stakeholder` as returned. */
  ownerType: AdminBillingAccountOwnerType | (string & {});
  /** The stakeholder of a user billing account. */
  ownerId: string | null;
  /** The owner's BillingAccount, when the source reports it. */
  billingAccountId?: string | null;
  /** Display name as returned; `null` renders "Not available". */
  ownerDisplayName: string | null;
  /** Secondary owner line, only when returned. */
  ownerSecondary: string | null;
  /** Tenant as returned by the source, never inferred from the owner. */
  tenantName: string | null;
  planName: string;
  planCode: string;
  lifecycleStatus: AdminSubscriptionStatus | (string & {});
  cancelAtPeriodEnd: boolean;
  currentPeriodEndUtc: string | null;
  nextBillingAtUtc: string | null;
  /** `null` when the source does not report renewal. */
  autoRenew: boolean | null;
}>;

/** One payment linked to the subscription (reference "Renewals & payments"). */
export type AdminSubscriptionPayment = Readonly<{
  id: string;
  createdAtUtc: string;
  /** `Purchase`, `Renewal` or `Payment`. */
  kind: string;
  merchantReference: string;
  paymentStatus: string;
  amount: number | string;
  currencyCode: string;
  /** The payment transaction's admin page. */
  href?: string;
}>;

export type AdminSubscriptionRenewalRow = Readonly<{
  id: string;
  targetPeriodStartUtc: string;
  targetPeriodEndUtc: string;
  expectedPrice: number | string;
  /** `null` when the currency code is not known for the renewal. */
  currencyCode: string | null;
  status: string;
  attempts: number;
  nextRetryAtUtc: string | null;
  completedAtUtc: string | null;
}>;

export type AdminSubscriptionAllocationRow = Readonly<{
  id: string;
  source: string;
  reason: string;
  planCode: string;
  billingInterval: string;
  startAtUtc: string;
  endAtUtc: string;
  createdAtUtc: string;
}>;

export type AdminSubscriptionSource =
  | Readonly<{ kind: "purchase"; providerName: string | null }>
  | Readonly<{ kind: "allocation"; allocationSource: string | null }>;

export type AdminSubscriptionDetail = AdminSubscriptionRow &
  Readonly<{
    billingInterval: string | null;
    /** Recurring actual amount, as returned. */
    planPrice: number | string | null;
    currencyCode: string | null;
    currentPeriodStartUtc: string | null;
    entitlementEndUtc?: string | null;
    startedAtUtc: string | null;
    source: AdminSubscriptionSource | null;
    /** Display text for a saved payment method, only when returned. */
    savedPaymentMethod: string | null;
    /** `Pending`, `Fulfilled` or `Blocked`; `null` without a purchase. */
    fulfillmentStatus: string | null;
    fulfillmentBlockedReason?: string | null;
    /** Totals reported by the backend; never summed by the frontend. */
    lifetimePaid: Readonly<{
      amount: number | string;
      currencyCode: string;
      paymentCount: number;
    }> | null;
    cancellation?: Readonly<{
      requestedAtUtc: string | null;
      reason: string | null;
      cancelledAtUtc: string | null;
      endedAtUtc: string | null;
    }> | null;
    statusHistory: readonly BillingTimelineEvent[] | null;
    payments: readonly AdminSubscriptionPayment[] | null;
    renewals?: readonly AdminSubscriptionRenewalRow[] | null;
    allocations?: readonly AdminSubscriptionAllocationRow[] | null;
    /** Set when a history list reached the backend's limit. */
    historyLimitReached?: number | null;
  }>;

/* ------------------------------------------------------------------------ */
/* Presentation                                                              */
/* ------------------------------------------------------------------------ */

const LIFECYCLE_STATUSES: Readonly<Record<string, StatusPresentation>> = {
  Active: { label: "Active", tone: "success" },
  Cancelled: { label: "Cancelled", tone: "neutral" },
  Expired: { label: "Expired", tone: "neutral" },
  Pending: { label: "Pending", tone: "info" },
  Scheduled: { label: "Scheduled", tone: "info" },
};

export function describeSubscriptionStatus(
  subscription: Pick<
    AdminSubscriptionRow,
    "lifecycleStatus" | "cancelAtPeriodEnd"
  >,
): StatusPresentation {
  if (
    subscription.cancelAtPeriodEnd &&
    subscription.lifecycleStatus === "Active"
  ) {
    return { label: "Cancels at period end", tone: "warning" };
  }
  return (
    LIFECYCLE_STATUSES[subscription.lifecycleStatus] ?? {
      label: subscription.lifecycleStatus,
      tone: "neutral",
    }
  );
}

export function ownerTypeLabel(ownerType: string): string {
  if (ownerType === "Stakeholder") return "User";
  if (ownerType === "Tenant") return "Tenant";
  return ownerType;
}

export function autoRenewLabel(autoRenew: boolean | null): string | null {
  if (autoRenew === null) return null;
  return autoRenew ? "On" : "Off";
}

const ALLOCATION_SOURCES: Readonly<Record<string, string>> = {
  AdminAllocation: "Admin allocation",
  Migration: "Migration",
  Promotion: "Promotion",
  Trial: "Trial",
};

export function allocationSourceLabel(source: string | null): string {
  return (source && ALLOCATION_SOURCES[source]) ?? "Allocation";
}

export function subscriptionSourceLabel(
  source: AdminSubscriptionSource | null,
): string | null {
  if (!source) return null;
  if (source.kind === "allocation")
    return `${allocationSourceLabel(source.allocationSource)} · complimentary`;
  return source.providerName
    ? `Paid purchase · ${source.providerName}`
    : "Paid purchase";
}

/* ------------------------------------------------------------------------ */
/* Actions                                                                   */
/* ------------------------------------------------------------------------ */

export const SUBSCRIPTION_ACTIONS = [
  "retryFulfillment",
  "cancelAtPeriodEnd",
  "cancelNow",
] as const;
export type SubscriptionAction = (typeof SUBSCRIPTION_ACTIONS)[number];

export const SUBSCRIPTION_REASON_MAX_LENGTH = adminSubscriptionReasonMaxLength;

/**
 * Actions that make sense for the reported state. Whether the backend
 * allows them is decided by the backend (an invalid transition is a 409).
 * There is no reactivation endpoint, so none is offered.
 */
export function availableSubscriptionActions(
  subscription: Pick<
    AdminSubscriptionDetail,
    "lifecycleStatus" | "cancelAtPeriodEnd" | "fulfillmentStatus"
  >,
): SubscriptionAction[] {
  const actions: SubscriptionAction[] = [];
  if (subscription.fulfillmentStatus === "Blocked") {
    actions.push("retryFulfillment");
  }
  const active = subscription.lifecycleStatus === "Active";
  if (active && !subscription.cancelAtPeriodEnd) {
    actions.push("cancelAtPeriodEnd");
  }
  if (active || subscription.lifecycleStatus === "Scheduled") {
    actions.push("cancelNow");
  }
  return actions;
}

export type SubscriptionActionCopy = Readonly<{
  /** Button label on the page. */
  label: string;
  title: string;
  description: string;
  confirmLabel: string;
  tone: "danger" | "primary";
  variant: "secondary" | "danger";
  /** Whether the backend contract requires an audit reason. */
  reasonRequired: boolean;
}>;

/**
 * Confirmation copy. None says the action has happened — the page shows
 * the backend's state after it responds.
 */
export function subscriptionActionCopy(
  action: SubscriptionAction,
  subscription: Pick<AdminSubscriptionDetail, "planName" | "ownerDisplayName">,
): SubscriptionActionCopy {
  const owner = subscription.ownerDisplayName ?? "this owner";
  switch (action) {
    case "retryFulfillment":
      return {
        confirmLabel: "Request retry",
        description: `Asks the backend to grant ${subscription.planName} to ${owner} again. No new payment is taken; the retry runs in the background.`,
        label: "Retry fulfillment",
        reasonRequired: false,
        title: "Retry fulfillment?",
        tone: "primary",
        variant: "secondary",
      };
    case "cancelAtPeriodEnd":
      return {
        confirmLabel: "Cancel at period end",
        description: `${subscription.planName} stays active for ${owner} until the current period ends and then does not renew.`,
        label: "Cancel at period end",
        reasonRequired: true,
        title: "Cancel at the end of the period?",
        tone: "danger",
        variant: "secondary",
      };
    case "cancelNow":
      return {
        confirmLabel: "Cancel immediately",
        description: `${owner} loses ${subscription.planName} access straight away. Refunds are not part of this action, and the subscription can't be resumed here.`,
        label: "Cancel now",
        reasonRequired: true,
        title: "Cancel immediately?",
        tone: "danger",
        variant: "danger",
      };
  }
}

/* ------------------------------------------------------------------------ */
/* Filters                                                                   */
/* ------------------------------------------------------------------------ */

/** The reference filters the backend supports; `""` means "Any". */
export type AdminSubscriptionFilters = Readonly<{
  status: "" | AdminSubscriptionStatus;
  /** Plan id. */
  plan: string;
  ownerType: "" | AdminBillingAccountOwnerType;
  renewal: "" | "on" | "off";
}>;

export const DEFAULT_SUBSCRIPTION_FILTERS: AdminSubscriptionFilters = {
  ownerType: "",
  plan: "",
  renewal: "",
  status: "",
};

export const subscriptionStatusFilterOptions = adminSubscriptionStatuses.map(
  (value) => ({ label: LIFECYCLE_STATUSES[value]?.label ?? value, value }),
);

export const ownerTypeFilterOptions = [
  { label: "User", value: "Stakeholder" },
  { label: "Tenant", value: "Tenant" },
] as const;

export const renewalFilterOptions = [
  { label: "On", value: "on" },
  { label: "Off", value: "off" },
] as const;

/** Why the reference search box is disabled. */
export const SUBSCRIPTION_SEARCH_UNAVAILABLE =
  "Search isn't available: the subscriptions API filters by status, plan, owner type and renewal only.";

type SearchParamsLike = Readonly<{ get(name: string): string | null }>;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function oneOf<const T extends string>(
  value: string | null,
  allowed: readonly { value: T }[],
): T | "" {
  return allowed.find((option) => option.value === value?.trim())?.value ?? "";
}

export function parseSubscriptionFilters(
  params: SearchParamsLike,
): AdminSubscriptionFilters {
  const plan = params.get("plan")?.trim() ?? "";
  return {
    ownerType: oneOf(params.get("owner"), ownerTypeFilterOptions),
    plan: GUID.test(plan) ? plan : "",
    renewal: oneOf(params.get("renewal"), renewalFilterOptions),
    status: oneOf(params.get("status"), subscriptionStatusFilterOptions),
  };
}

export function subscriptionFiltersToSearchParams(
  filters: AdminSubscriptionFilters,
): URLSearchParams {
  const params = new URLSearchParams();
  const entries: [string, string][] = [
    ["status", filters.status],
    ["plan", filters.plan],
    ["owner", filters.ownerType],
    ["renewal", filters.renewal],
  ];
  for (const [name, value] of entries) {
    if (value) params.set(name, value);
  }
  return params;
}

export function hasActiveSubscriptionFilters(
  filters: AdminSubscriptionFilters,
): boolean {
  return subscriptionFiltersToSearchParams(filters).toString() !== "";
}

import type { AdminSubscriptionPlanResponse } from "../admin-subscription-plans/contracts";

/**
 * Wire contracts for admin subscription management
 * (`api/v1/admin/subscriptions`, backend `AdminSubscriptionsController`).
 *
 * Reads need `subscriptions.read`. Lifecycle actions need
 * `subscriptions.manage` and a single-use step-up proof bound to the exact
 * request. Money is an actual currency amount (`decimal` on the wire) and
 * is never rescaled. Enumerated strings stay `string` because the backend may
 * add values; the literal lists document the known ones. Allocation
 * (`POST allocations`, CAF-FE-016) needs `subscriptions.allocate` and its own
 * step-up proof.
 */

export const adminSubscriptionStatuses = [
  "Pending",
  "Scheduled",
  "Active",
  "Cancelled",
  "Expired",
] as const;
export type AdminSubscriptionStatus =
  (typeof adminSubscriptionStatuses)[number];

export const adminBillingAccountOwnerTypes = ["Tenant", "Stakeholder"] as const;
export type AdminBillingAccountOwnerType =
  (typeof adminBillingAccountOwnerTypes)[number];

export const adminAllocationSources = [
  "AdminAllocation",
  "Promotion",
  "Migration",
  "Trial",
] as const;
export type AdminAllocationSource = (typeof adminAllocationSources)[number];

/** An actual currency amount as the backend serializes `decimal`. */
export type AdminMoneyAmount = number | string;

export type AdminSubscriptionSummary = {
  subscriptionId: string;
  tenantId: string;
  tenantName: string;
  billingAccountId: string;
  billingAccountOwnerType: string;
  stakeholderId?: string | null;
  billingAccountDisplayName: string;
  planId: string;
  planCode: string;
  planName: string;
  status: string;
  currentPeriodStartUtc?: string | null;
  currentPeriodEndUtc?: string | null;
  entitlementStartUtc?: string | null;
  entitlementEndUtc?: string | null;
  nextBillingAtUtc?: string | null;
  autoRenew: boolean;
  cancelAtPeriodEnd: boolean;
  createdAtUtc: string;
  /** `Purchase`, `Allocation` or `Unknown`. */
  origin: string;
  allocationSource?: string | null;
};

export type ListAdminSubscriptionsQuery = {
  tenantId?: string;
  billingAccountId?: string;
  billingAccountOwnerType?: AdminBillingAccountOwnerType;
  stakeholderId?: string;
  planId?: string;
  status?: AdminSubscriptionStatus;
  allocationSource?: AdminAllocationSource;
  autoRenew?: boolean;
  cancelAtPeriodEnd?: boolean;
  /** ISO 8601 timestamps (`DateTimeOffset`). */
  createdFromUtc?: string;
  createdToUtc?: string;
  currentPeriodFromUtc?: string;
  currentPeriodToUtc?: string;
  cursor?: string;
  /** 1–100; the backend defaults to 20. */
  limit?: number;
};

export type ListAdminSubscriptionsResponse = {
  items: Array<AdminSubscriptionSummary>;
  nextCursor?: string | null;
};

export type AdminSubscriptionPathParams = { subscriptionId: string };
export type AdminSubscriptionDetailQuery = {
  /** 1–200; the backend defaults to 50. */
  historyLimit?: number;
};

export type AdminSubscriptionPurchase = {
  purchaseId: string;
  paymentTransactionId: string;
  expectedAmount: AdminMoneyAmount;
  expectedCurrencyId: string;
  initiatedByStakeholderId: string;
  createdAtUtc: string;
  fulfilledAtUtc?: string | null;
  fulfillmentBlockedAtUtc?: string | null;
  fulfillmentBlockedReason?: string | null;
};

export type AdminSubscriptionPeriod = {
  periodId: string;
  periodStartUtc: string;
  periodEndUtc: string;
  planCode: string;
  nominalPrice: AdminMoneyAmount;
  currencyId: string;
  billingInterval: string;
  /** `PaidPurchase`, `AdministrativeAllocation` or `PaidRenewal`. */
  activationSource: string;
  paymentTransactionId?: string | null;
  operationId: string;
};

export type AdminSubscriptionPayment = {
  paymentTransactionId: string;
  merchantReference: string;
  amount: AdminMoneyAmount;
  currencyId: string;
  currencyCode: string;
  paymentStatus: string;
  renewalId?: string | null;
  createdAtUtc: string;
  completedAtUtc?: string | null;
  failedAtUtc?: string | null;
};

export type AdminSubscriptionRenewalAttempt = {
  attemptId: string;
  attemptNumber: number;
  paymentTransactionId?: string | null;
  status: string;
  failureCode?: string | null;
  failureReason?: string | null;
  createdAtUtc: string;
  completedAtUtc?: string | null;
};

export type AdminSubscriptionRenewal = {
  renewalId: string;
  targetPeriodStartUtc: string;
  targetPeriodEndUtc: string;
  expectedPrice: AdminMoneyAmount;
  currencyId: string;
  status: string;
  createdAtUtc: string;
  completedAtUtc?: string | null;
  nextRetryAtUtc?: string | null;
  attempts: Array<AdminSubscriptionRenewalAttempt>;
};

export type AdminSubscriptionStatusHistoryEntry = {
  historyId: string;
  previousStatus?: string | null;
  newStatus: string;
  reason: string;
  details?: string | null;
  actorId?: string | null;
  operationId: string;
  paymentTransactionId?: string | null;
  occurredAtUtc: string;
};

export type AdminSubscriptionAllocation = {
  allocationId: string;
  allocationSource: string;
  reason: string;
  allocatedByActorId: string;
  operationId: string;
  planId: string;
  planCode: string;
  nominalPrice: AdminMoneyAmount;
  currencyId: string;
  billingInterval: string;
  startAtUtc: string;
  endAtUtc: string;
  createdAtUtc: string;
};

/** History collections are bounded by `historyLimit`, newest first. */
export type AdminSubscriptionDetailResponse = {
  subscription: AdminSubscriptionSummary;
  cancellationRequestedAtUtc?: string | null;
  cancellationReason?: string | null;
  cancelledAtUtc?: string | null;
  endedAtUtc?: string | null;
  lastSuccessfulPaymentTransactionId?: string | null;
  stakeholder?: {
    stakeholderId: string;
    firstName: string;
    lastName: string;
  } | null;
  plan: AdminSubscriptionPlanResponse;
  purchase?: AdminSubscriptionPurchase | null;
  periods: Array<AdminSubscriptionPeriod>;
  payments: Array<AdminSubscriptionPayment>;
  renewals: Array<AdminSubscriptionRenewal>;
  statusHistory: Array<AdminSubscriptionStatusHistoryEntry>;
  allocations: Array<AdminSubscriptionAllocation>;
  historyLimit: number;
};

/** Cancellation requests; `tenantId` must be the subscription's tenant. */
export type AdminSubscriptionCancellationRequest = {
  tenantId: string;
  /** Required, at most 1000 characters. */
  reason: string;
};

export type AdminSubscriptionLifecycleResponse = {
  subscriptionId: string;
  status: string;
  autoRenew: boolean;
  cancelAtPeriodEnd: boolean;
  currentPeriodEndUtc?: string | null;
  entitlementEndUtc?: string | null;
  cancellationRequestedAtUtc?: string | null;
  cancelledAtUtc?: string | null;
  endedAtUtc?: string | null;
  cancellationReason?: string | null;
};

export type RetryPurchaseFulfillmentRequest = {
  tenantId: string;
  /** Optional, at most 1000 characters. */
  reason?: string;
};

/**
 * `202 Accepted`: the retry was requested, not completed. `status` is the
 * backend enum (serialized as its number).
 */
export type RetryPurchaseFulfillmentResponse = {
  status: number | string;
  purchaseId?: string | null;
  paymentTransactionId?: string | null;
  error?: string | null;
};

export const adminSubscriptionReasonMaxLength = 1000;

/**
 * Complimentary allocation (backend `AllocateSubscriptionRequest`). The
 * backend resolves the owner's BillingAccount; the client never sends one.
 *
 * - `stakeholderId` is required for `Stakeholder` and must be omitted (or
 *   `null`) for `Tenant`; the stakeholder must belong to `tenantId`.
 * - `startAtUtc` omitted starts the entitlement now; a past value is
 *   rejected. `endAtUtc` omitted ends after one `billingInterval` of the
 *   plan; when both are sent the end must be later.
 * - `billingInterval` may be omitted only for a single-interval plan.
 * - `autoRenew` must be omitted or `false`: allocations never renew.
 * - `idempotencyKey` is one UUID per logical allocation. Resending the same
 *   key with the same fields replays the original (`200`); the same key with
 *   different fields is a `409`.
 */
export type AllocateAdminSubscriptionRequest = {
  tenantId: string;
  billingAccountOwnerType: AdminBillingAccountOwnerType;
  stakeholderId?: string | null;
  planId: string;
  /** ISO 8601 timestamp. */
  startAtUtc?: string | null;
  /** ISO 8601 timestamp. */
  endAtUtc?: string | null;
  allocationSource: AdminAllocationSource;
  /** Required, at most 1000 characters. */
  reason: string;
  idempotencyKey: string;
  autoRenew?: false | null;
  /** Documented values are `Monthly` and `Yearly`. */
  billingInterval?: string | null;
};

/**
 * The allocation as recorded. `status` is the subscription's status
 * (`Scheduled` for a future start, otherwise `Active`); the entitlement
 * dates are the backend's, never computed by the client.
 */
export type AllocateAdminSubscriptionResponse = {
  subscriptionId: string;
  allocationId: string;
  tenantId: string;
  billingAccountId: string;
  planId: string;
  status: string;
  allocationSource: string;
  entitlementStartUtc: string;
  entitlementEndUtc: string;
  autoRenew: boolean;
};

/** Backend `SubscriptionAllocation.MaxReasonLength`. */
export const adminAllocationReasonMaxLength = 1000;

export const adminSubscriptionStepUpOperations = {
  allocate: "admin.subscriptions.allocate",
  cancelImmediately: "admin.subscriptions.cancel-immediately",
  cancelAtPeriodEnd: "admin.subscriptions.cancel-at-period-end",
  retryPurchaseFulfillment: "admin.subscriptions.retry-purchase-fulfillment",
} as const;

export const adminSubscriptionsOperations = {
  list: { method: "GET", path: "/api/v1/admin/subscriptions" },
  allocate: { method: "POST", path: "/api/v1/admin/subscriptions/allocations" },
  detail: {
    method: "GET",
    path: "/api/v1/admin/subscriptions/{subscriptionId}",
  },
  cancelImmediately: {
    method: "POST",
    path: "/api/v1/admin/subscriptions/{subscriptionId}/immediate-cancellation",
  },
  cancelAtPeriodEnd: {
    method: "POST",
    path: "/api/v1/admin/subscriptions/{subscriptionId}/cancellation-at-period-end",
  },
  retryPurchaseFulfillment: {
    method: "POST",
    path: "/api/v1/admin/subscriptions/{subscriptionId}/purchase-fulfillment-retries",
  },
} as const;

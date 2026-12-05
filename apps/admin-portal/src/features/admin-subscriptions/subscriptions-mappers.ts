import { isApiError } from "@template/api-client";
import type {
  AdminSubscriptionDetailResponse,
  AdminSubscriptionSummary,
  ListAdminSubscriptionsQuery,
} from "@template/api-client/admin-subscriptions";
import type {
  AdminDetailState,
  AdminListState,
} from "../admin-billing-shared/billing-model";
import { humanizeStatus } from "../admin-billing-shared/billing-model";
import type { BillingTimelineEvent } from "../admin-billing-shared/billing-sections";
import type {
  AdminSubscriptionDetail,
  AdminSubscriptionFilters,
  AdminSubscriptionPayment,
  AdminSubscriptionRow,
} from "./subscriptions-model";
import {
  readErrorMessage,
  forbiddenRequestDetails,
} from "@/components/admin-patterns";

/*
 * Maps the admin subscription API into the view model. Nothing is summed,
 * converted or invented: amounts and dates are passed through, and figures
 * the backend does not report (lifetime paid, saved payment method,
 * provider name) stay `null`.
 */

export const SUBSCRIPTIONS_READ_PERMISSION = "subscriptions.read";
export const SUBSCRIPTIONS_PAGE_SIZE = 20;

export function subscriptionsListQuery(
  filters: AdminSubscriptionFilters,
): Omit<ListAdminSubscriptionsQuery, "cursor"> {
  return {
    autoRenew: filters.renewal === "" ? undefined : filters.renewal === "on",
    billingAccountOwnerType: filters.ownerType || undefined,
    limit: SUBSCRIPTIONS_PAGE_SIZE,
    planId: filters.plan || undefined,
    status: filters.status || undefined,
  };
}

export function mapSubscriptionRow(
  summary: AdminSubscriptionSummary,
): AdminSubscriptionRow {
  return {
    autoRenew: summary.autoRenew,
    billingAccountId: summary.billingAccountId || null,
    cancelAtPeriodEnd: summary.cancelAtPeriodEnd,
    currentPeriodEndUtc: summary.currentPeriodEndUtc ?? null,
    id: summary.subscriptionId,
    lifecycleStatus: summary.status,
    nextBillingAtUtc: summary.nextBillingAtUtc ?? null,
    ownerDisplayName: summary.billingAccountDisplayName || null,
    ownerId: summary.stakeholderId ?? null,
    ownerSecondary: null,
    ownerType: summary.billingAccountOwnerType,
    planCode: summary.planCode,
    planName: summary.planName,
    tenantId: summary.tenantId,
    tenantName: summary.tenantName || null,
  };
}

const HISTORY_LABELS: Readonly<Record<string, string>> = {
  Active: "Activated",
  Cancelled: "Cancelled",
  Expired: "Expired",
  Pending: "Pending",
  Scheduled: "Scheduled",
};

function statusHistory(
  detail: AdminSubscriptionDetailResponse,
): BillingTimelineEvent[] {
  return detail.statusHistory.map((entry) => ({
    atUtc: entry.occurredAtUtc,
    id: entry.historyId,
    label: [
      HISTORY_LABELS[entry.newStatus] ?? humanizeStatus(entry.newStatus),
      entry.reason ? `— ${humanizeStatus(entry.reason)}` : null,
    ]
      .filter(Boolean)
      .join(" "),
    source: entry.actorId ? "Administrator" : "System",
  }));
}

function payments(
  detail: AdminSubscriptionDetailResponse,
): AdminSubscriptionPayment[] {
  const purchaseTransaction = detail.purchase?.paymentTransactionId;
  return detail.payments.map((payment) => ({
    amount: payment.amount,
    createdAtUtc: payment.createdAtUtc,
    currencyCode: payment.currencyCode,
    href: `/payments/${encodeURIComponent(payment.paymentTransactionId)}`,
    id: payment.paymentTransactionId,
    kind: payment.renewalId
      ? "Renewal"
      : payment.paymentTransactionId === purchaseTransaction
        ? "Purchase"
        : "Payment",
    merchantReference: payment.merchantReference,
    paymentStatus: payment.paymentStatus,
  }));
}

function fulfillmentStatus(
  purchase: AdminSubscriptionDetailResponse["purchase"],
): string | null {
  if (!purchase) return null;
  if (purchase.fulfilledAtUtc) return "Fulfilled";
  if (purchase.fulfillmentBlockedAtUtc) return "Blocked";
  return "Pending";
}

/** A currency code for an id, from the plan or a payment in that currency. */
function currencyCodeFor(
  detail: AdminSubscriptionDetailResponse,
  currencyId: string,
): string | null {
  if (detail.plan.currencyId === currencyId) return detail.plan.currencyCode;
  return (
    detail.payments.find((payment) => payment.currencyId === currencyId)
      ?.currencyCode ?? null
  );
}

export function mapSubscriptionDetail(
  detail: AdminSubscriptionDetailResponse,
): AdminSubscriptionDetail {
  const summary = detail.subscription;
  const row = mapSubscriptionRow(summary);
  // Periods are newest first; the latest period carries the price and
  // interval the subscription is on.
  const period = detail.periods[0];
  const allocated = summary.origin === "Allocation";
  const owner = detail.stakeholder
    ? `${detail.stakeholder.firstName} ${detail.stakeholder.lastName}`.trim()
    : null;
  const lists = [
    detail.statusHistory,
    detail.payments,
    detail.renewals,
    detail.allocations,
    detail.periods,
  ];
  return {
    ...row,
    allocations: detail.allocations.map((allocation) => ({
      billingInterval: allocation.billingInterval,
      createdAtUtc: allocation.createdAtUtc,
      endAtUtc: allocation.endAtUtc,
      id: allocation.allocationId,
      planCode: allocation.planCode,
      reason: allocation.reason,
      source: allocation.allocationSource,
      startAtUtc: allocation.startAtUtc,
    })),
    billingInterval: period?.billingInterval ?? null,
    cancellation:
      detail.cancellationRequestedAtUtc ||
      detail.cancelledAtUtc ||
      detail.endedAtUtc
        ? {
            cancelledAtUtc: detail.cancelledAtUtc ?? null,
            endedAtUtc: detail.endedAtUtc ?? null,
            reason: detail.cancellationReason ?? null,
            requestedAtUtc: detail.cancellationRequestedAtUtc ?? null,
          }
        : null,
    currencyCode: period ? currencyCodeFor(detail, period.currencyId) : null,
    currentPeriodStartUtc: summary.currentPeriodStartUtc ?? null,
    entitlementEndUtc: summary.entitlementEndUtc ?? null,
    fulfillmentBlockedReason: detail.purchase?.fulfillmentBlockedReason ?? null,
    fulfillmentStatus: fulfillmentStatus(detail.purchase),
    historyLimitReached: lists.some(
      (list) => list.length >= detail.historyLimit,
    )
      ? detail.historyLimit
      : null,
    // The API reports no lifetime totals; they are never summed here.
    lifetimePaid: null,
    ownerDisplayName: owner || row.ownerDisplayName,
    payments: payments(detail),
    // A complimentary allocation is not billed; its nominal price is not a
    // recurring charge.
    planPrice: period && !allocated ? period.nominalPrice : null,
    renewals: detail.renewals.map((renewal) => ({
      attempts: renewal.attempts.length,
      completedAtUtc: renewal.completedAtUtc ?? null,
      currencyCode: currencyCodeFor(detail, renewal.currencyId),
      expectedPrice: renewal.expectedPrice,
      id: renewal.renewalId,
      nextRetryAtUtc: renewal.nextRetryAtUtc ?? null,
      status: renewal.status,
      targetPeriodEndUtc: renewal.targetPeriodEndUtc,
      targetPeriodStartUtc: renewal.targetPeriodStartUtc,
    })),
    savedPaymentMethod: null,
    source:
      summary.origin === "Purchase"
        ? { kind: "purchase", providerName: null }
        : allocated
          ? {
              allocationSource: summary.allocationSource ?? null,
              kind: "allocation",
            }
          : null,
    startedAtUtc: summary.entitlementStartUtc ?? summary.createdAtUtc,
    statusHistory: statusHistory(detail),
  };
}

export function subscriptionsErrorState(error: unknown) {
  return isApiError(error) && error.kind === "forbidden"
    ? ({
        permission: SUBSCRIPTIONS_READ_PERMISSION,
        requestDetails: forbiddenRequestDetails(error),
        state: "forbidden",
      } as const)
    : ({
        message: readErrorMessage(error, "Subscriptions could not be loaded."),
        state: "error",
      } as const);
}

export function subscriptionsListState(
  query: Readonly<{
    rows: readonly AdminSubscriptionRow[];
    hasData: boolean;
    error: unknown;
    isPending: boolean;
  }>,
): AdminListState<AdminSubscriptionRow> {
  if (query.isPending) return { state: "loading" };
  if (!query.hasData) return subscriptionsErrorState(query.error);
  return {
    page: 1,
    pageSize: Math.max(query.rows.length, SUBSCRIPTIONS_PAGE_SIZE),
    rows: query.rows,
    state: "ready",
    totalPages: 1,
  };
}

export function subscriptionDetailState(
  query: Readonly<{
    data?: AdminSubscriptionDetailResponse;
    error: unknown;
    isPending: boolean;
  }>,
  validId: boolean,
): AdminDetailState<AdminSubscriptionDetail> {
  if (!validId) return { state: "notFound" };
  if (query.isPending) return { state: "loading" };
  if (!query.data) {
    return isApiError(query.error) && query.error.kind === "not-found"
      ? { state: "notFound" }
      : subscriptionsErrorState(query.error);
  }
  return { record: mapSubscriptionDetail(query.data), state: "ready" };
}

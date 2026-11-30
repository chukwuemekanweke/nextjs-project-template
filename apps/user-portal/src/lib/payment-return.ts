import type {
  BillingAccountOwnerType,
  GetSubscriptionPurchaseStatusQueryResponse,
} from "@template/api-client/subscriptions";
import { billingRoutes } from "@/config/billing";
import { isBackendId } from "./billing-display";
import type { CheckoutAttempt } from "./checkout-attempt";

/**
 * Which provider return route the customer landed on. It is only a UI hint
 * for wording; it never decides the outcome. `undefined` is the hint-free
 * `/billing/checkout/return` route.
 */
export type ProviderReturnHint = "cancelled" | "success" | undefined;

/** Validated shape of the provider-return purchaseId query parameter. */
export type PaymentReturnPurchaseParameter =
  | Readonly<{ kind: "absent" }>
  | Readonly<{ kind: "invalid" }>
  | Readonly<{ kind: "valid"; purchaseId: string }>;

/**
 * Validates the provider-return lookup key at the route boundary. Repeated
 * values are rejected deliberately, even when identical, so the route never
 * silently chooses between ambiguous provider input.
 */
export function parsePaymentReturnPurchaseParameter(
  value: string | string[] | undefined,
): PaymentReturnPurchaseParameter {
  if (value === undefined) return { kind: "absent" };
  if (Array.isArray(value) || !isBackendId(value)) return { kind: "invalid" };
  return { kind: "valid", purchaseId: value };
}

export type PaymentReturnPurchaseResolution =
  | Readonly<{ kind: "invalid" }>
  | Readonly<{ kind: "loading" }>
  | Readonly<{ kind: "missing"; planId?: string }>
  | Readonly<{
      attempt?: CheckoutAttempt;
      kind: "resolved";
      purchaseId: string;
      source: "storage" | "url";
    }>;

/**
 * Resolves URL-first purchase correlation and optional matching presentation
 * metadata. An explicit invalid value never falls back to browser storage.
 */
export function resolvePaymentReturnPurchase(
  parameter: PaymentReturnPurchaseParameter,
  attempt: CheckoutAttempt | null | undefined,
  ownerType: BillingAccountOwnerType,
): PaymentReturnPurchaseResolution {
  if (parameter.kind === "invalid") return { kind: "invalid" };
  if (parameter.kind === "valid") {
    const matchingAttempt =
      attempt?.billingAccountOwnerType === ownerType &&
      attempt.purchaseId === parameter.purchaseId
        ? attempt
        : undefined;
    return {
      attempt: matchingAttempt,
      kind: "resolved",
      purchaseId: parameter.purchaseId,
      source: "url",
    };
  }
  if (attempt === undefined) return { kind: "loading" };
  if (
    attempt?.billingAccountOwnerType === ownerType &&
    isBackendId(attempt.purchaseId)
  ) {
    return {
      attempt,
      kind: "resolved",
      purchaseId: attempt.purchaseId,
      source: "storage",
    };
  }
  return {
    kind: "missing",
    planId:
      attempt?.billingAccountOwnerType === ownerType
        ? attempt.planId
        : undefined,
  };
}

export type PaymentReturnView =
  /** Backend confirmed payment and an active subscription. */
  | "active"
  /** Payment received; fulfillment has not activated the subscription yet. */
  | "activating"
  /** Payment confirmed; the subscription starts later. */
  | "scheduled"
  /** Payment not confirmed yet (still payable, or awaiting provider). */
  | "pending"
  /** The customer left the provider page and the backend has no payment yet. */
  | "not-completed"
  /** Backend confirmed no payment was taken after a cancellation. */
  | "cancelled"
  | "failed"
  | "expired"
  | "underpaid"
  | "blocked"
  | "subscription-ended"
  | "unknown";

/**
 * Maps the authoritative purchase status to what the return routes show.
 *
 * - Success needs `SubscriptionActive`; a paid but unfulfilled purchase is
 *   `activating`, never success.
 * - The route hint never overrides the backend. Only `PaymentCancelled`
 *   resolves to cancellation; `PaymentFailed` remains a failure everywhere.
 * - While the backend has no payment, a cancel return is `not-completed`
 *   (the checkout can still be paid until it expires), never `cancelled`.
 */
export function resolvePaymentReturnView(
  status: Pick<GetSubscriptionPurchaseStatusQueryResponse, "status">,
  hint: ProviderReturnHint,
): PaymentReturnView {
  switch (status.status) {
    case "SubscriptionActive":
      return "active";
    case "SubscriptionScheduled":
      return "scheduled";
    case "PaymentSucceededFulfillmentPending":
      return "activating";
    case "PurchaseInitiated":
    case "PaymentPending":
      return hint === "cancelled" ? "not-completed" : "pending";
    case "PaymentCancelled":
      return "cancelled";
    case "PaymentFailed":
      return "failed";
    case "PaymentExpired":
      return "expired";
    case "PaymentUnderpaid":
      return "underpaid";
    case "FulfillmentBlocked":
      return "blocked";
    case "SubscriptionCancelled":
    case "SubscriptionExpired":
      return "subscription-ended";
    default:
      return "unknown";
  }
}

/**
 * The route whose URL matches a confirmed outcome, when the customer is on a
 * different one (for example Bachs sent them to the cancel URL but the backend
 * reports an active subscription). Only backend-confirmed outcomes move.
 */
export function canonicalPaymentReturnRoute(
  view: PaymentReturnView,
  hint: ProviderReturnHint,
  purchaseId: string,
  purchaseIdInUrl = true,
): string | undefined {
  if ((view === "active" || view === "scheduled") && hint !== "success") {
    return billingRoutes.checkoutSuccessForPurchase(purchaseId);
  }
  if (view === "cancelled" && hint !== "cancelled") {
    return billingRoutes.checkoutCancelledForPurchase(purchaseId);
  }
  if (!purchaseIdInUrl) {
    if (hint === "success") {
      return billingRoutes.checkoutSuccessForPurchase(purchaseId);
    }
    if (hint === "cancelled") {
      return billingRoutes.checkoutCancelledForPurchase(purchaseId);
    }
    return billingRoutes.checkoutReturnForPurchase(purchaseId);
  }
  return undefined;
}

/** Views that are still waiting on the backend and keep polling. */
export function isAwaitingBackend(view: PaymentReturnView): boolean {
  return (
    view === "pending" ||
    view === "activating" ||
    view === "not-completed" ||
    view === "unknown"
  );
}

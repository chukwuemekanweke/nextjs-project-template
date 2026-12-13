import type { BillingAccountOwnerType } from "@template/api-client/subscriptions";

/**
 * The billing account this portal manages for the signed-in user.
 *
 * The backend derives the concrete BillingAccount from the authenticated actor
 * and this owner type; the portal never sends account ids. User Portal billing
 * is personal (`Stakeholder`). A product that bills the tenant organization
 * from this portal changes this resolution in one place; the backend remains
 * responsible for authorizing whoever may act for a `Tenant` account.
 */
export function resolveBillingOwnerType(): BillingAccountOwnerType {
  return "Stakeholder";
}

export const billingRoutes = {
  overview: "/billing",
  /** Full billing history; linked when the pricing grid replaces it on /billing. */
  history: "/billing/history",
  invoices: "/billing/invoices",
  invoice: (invoiceId: string) =>
    `/billing/invoices/${encodeURIComponent(invoiceId)}`,
  receipts: "/billing/receipts",
  receipt: (receiptId: string) =>
    `/billing/receipts/${encodeURIComponent(receiptId)}`,
  dashboard: "/dashboard",
  checkout: "/billing/checkout",
  /**
   * Provider return destinations. The backend sends absolute versions of the
   * success/cancelled routes to Bachs through the intent-specific
   * `Payments:Bachs:ReturnUrls:SubscriptionPurchase` configuration and appends
   * the purchase id. Each route verifies that purchase with the backend before
   * showing an outcome. `checkoutReturn` is the hint-free equivalent for
   * providers with a single return URL.
   */
  checkoutReturn: "/billing/checkout/return",
  checkoutSuccess: "/billing/checkout/success",
  checkoutCancelled: "/billing/checkout/cancelled",
  checkoutReturnForPurchase: (purchaseId: string) =>
    `/billing/checkout/return?${new URLSearchParams({ purchaseId }).toString()}`,
  checkoutSuccessForPurchase: (purchaseId: string) =>
    `/billing/checkout/success?${new URLSearchParams({ purchaseId }).toString()}`,
  checkoutCancelledForPurchase: (purchaseId: string) =>
    `/billing/checkout/cancelled?${new URLSearchParams({ purchaseId }).toString()}`,
  purchase: (purchaseId: string) =>
    `/billing/purchases/${encodeURIComponent(purchaseId)}`,
  checkoutForPlan: (planId: string, billingInterval?: string) =>
    `/billing/checkout?${new URLSearchParams(
      billingInterval ? { billingInterval, planId } : { planId },
    ).toString()}`,
} as const;

/**
 * Wire contracts for admin subscription plan management
 * (`api/v1/admin/subscription-plans`, backend `AdminSubscriptionPlansController`).
 *
 * Prices are authoritative actual currency amounts (NGN 1,500.50 is
 * `1500.50`, `decimal` on the wire). They are never rescaled.
 *
 * Every write requires the `subscriptions.plans.manage` permission and a
 * single-use step-up authorization proof bound to the exact request (see the
 * `operation` names below). Plans are never deleted; deactivation stops new
 * purchases and allocations while existing subscriptions and history remain.
 */

export const adminPlanBillingIntervals = ["Monthly", "Yearly"] as const;
export type AdminPlanBillingInterval =
  (typeof adminPlanBillingIntervals)[number];

export type AdminSubscriptionPlanPrice = {
  /** Documented values are in `adminPlanBillingIntervals`. */
  billingInterval: string;
  /** Actual currency amount. */
  price: number | string;
};

export type AdminSubscriptionPlanResponse = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  features?: Array<string> | null;
  prices: Array<AdminSubscriptionPlanPrice>;
  currencyId: string;
  currencyCode: string;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc?: string | null;
};

export type ListAdminSubscriptionPlansQuery = {
  /** Omit for every plan. */
  isActive?: boolean;
};
export type ListAdminSubscriptionPlansResponse =
  Array<AdminSubscriptionPlanResponse>;

export type AdminSubscriptionPlanPriceRequest = {
  billingInterval: AdminPlanBillingInterval;
  /**
   * Actual currency amount, zero or more, sent as an exact JSON number. It
   * may carry at most the currency's `decimalPlaces`; the backend rejects
   * (never rounds) more.
   */
  price: number;
};

export type CreateAdminSubscriptionPlanRequest = {
  /** Unique, at most 50 characters of letters, digits, `_` or `-`. */
  code: string;
  /** At most 200 characters. */
  name: string;
  /** One price per offered interval; intervals are distinct. */
  prices: Array<AdminSubscriptionPlanPriceRequest>;
  currencyId: string;
  isActive: boolean;
  /** At most 1000 characters. */
  description?: string;
  /** At most 20 entries of 200 characters. */
  features?: Array<string>;
  /** Audit reason, at most 1000 characters. */
  reason?: string;
};

/**
 * Code, currency and activation cannot change here. `prices` must keep every
 * interval the plan already offers (an interval may be added). Omitting
 * `description` or `features` clears them.
 */
export type UpdateAdminSubscriptionPlanRequest = {
  name: string;
  prices: Array<AdminSubscriptionPlanPriceRequest>;
  description?: string;
  features?: Array<string>;
  reason?: string;
};

export type SetAdminSubscriptionPlanActivationRequest = {
  isActive: boolean;
  reason?: string;
};

export type AdminSubscriptionPlanPathParams = { planId: string };

/** Backend validation limits, mirrored for early client-side feedback. */
export const adminSubscriptionPlanLimits = {
  codeMaxLength: 50,
  codePattern: /^[A-Za-z0-9_-]+$/,
  descriptionMaxLength: 1000,
  featureMaxLength: 200,
  maxFeatures: 20,
  nameMaxLength: 200,
  reasonMaxLength: 1000,
} as const;

/** Step-up operation names bound into each write's authorization proof. */
export const adminSubscriptionPlanStepUpOperations = {
  create: "admin.subscription-plans.create",
  update: "admin.subscription-plans.update",
  setActivation: "admin.subscription-plans.set-activation",
} as const;

export const adminSubscriptionPlansOperations = {
  list: { method: "GET", path: "/api/v1/admin/subscription-plans" },
  create: { method: "POST", path: "/api/v1/admin/subscription-plans" },
  update: { method: "PUT", path: "/api/v1/admin/subscription-plans/{planId}" },
  setActivation: {
    method: "PUT",
    path: "/api/v1/admin/subscription-plans/{planId}/activation",
  },
} as const;

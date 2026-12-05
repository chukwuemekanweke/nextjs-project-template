/**
 * Wire contracts for the read-only admin tenant directory
 * (`api/v1/admin/tenants`, backend `AdminTenantsController`), used to pick
 * a target tenant before allocating a subscription.
 *
 * Needs `subscriptions.allocate` and an active session; no step-up. Lists
 * non-deleted tenants across every tenant, ordered by name then id, with an
 * optional case-insensitive name search and an opaque continuation cursor.
 */

export type AdminTenant = {
  id: string;
  name: string;
};

export type ListAdminTenantsQuery = {
  /** Case-insensitive name fragment, at most 200 characters. */
  search?: string;
  /** Opaque `nextCursor` from the previous page. */
  cursor?: string;
  /** 1–100; the backend defaults to 20. */
  limit?: number;
};

export type ListAdminTenantsResponse = {
  items: Array<AdminTenant>;
  nextCursor?: string | null;
};

/** Backend `ListAdminTenantsValidator` bounds. */
export const adminTenantSearchMaxLength = 200;
export const adminTenantsMaxLimit = 100;

export const adminTenantsOperations = {
  list: { method: "GET", path: "/api/v1/admin/tenants" },
} as const;

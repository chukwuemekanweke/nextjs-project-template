import "server-only";

import {
  adminAllocationSources,
  adminBillingAccountOwnerTypes,
  adminSubscriptionReasonMaxLength,
  adminSubscriptionStatuses,
  type AdminAllocationSource,
  type AdminBillingAccountOwnerType,
  type AdminSubscriptionStatus,
  type ListAdminSubscriptionsQuery,
} from "@template/api-client/admin-subscriptions";
import { isGuid } from "@/lib/admin-step-up";

/*
 * Allowlisted requests for the subscription BFF routes. Only documented
 * filters are forwarded, each validated (GUIDs, backend enum names,
 * booleans, ISO timestamps, a bounded cursor and limit); anything else in
 * the URL is dropped. The backend stays authoritative for business rules.
 */

export type Parsed<T> =
  Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; title: string }>;

const ISO_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,7})?)?(Z|[+-]\d{2}:\d{2})$/;
const CURSOR = /^[A-Za-z0-9._~+/=-]{1,512}$/;

const fail = (title: string) => ({ ok: false, title }) as const;

export function parseSubscriptionListQuery(
  url: string,
): Parsed<ListAdminSubscriptionsQuery> {
  const params = new URL(url).searchParams;
  const query: ListAdminSubscriptionsQuery = {};
  for (const [name, key] of [
    ["TenantId", "tenantId"],
    ["BillingAccountId", "billingAccountId"],
    ["StakeholderId", "stakeholderId"],
    ["PlanId", "planId"],
  ] as const) {
    const value = params.get(name);
    if (value === null) continue;
    if (!isGuid(value)) return fail(`${name} must be a GUID.`);
    query[key] = value;
  }
  const ownerType = params.get("BillingAccountOwnerType");
  if (ownerType !== null) {
    if (
      !adminBillingAccountOwnerTypes.includes(
        ownerType as AdminBillingAccountOwnerType,
      )
    )
      return fail("Unknown BillingAccountOwnerType.");
    query.billingAccountOwnerType = ownerType as AdminBillingAccountOwnerType;
  }
  const status = params.get("Status");
  if (status !== null) {
    if (!adminSubscriptionStatuses.includes(status as AdminSubscriptionStatus))
      return fail("Unknown Status.");
    query.status = status as AdminSubscriptionStatus;
  }
  const source = params.get("AllocationSource");
  if (source !== null) {
    if (!adminAllocationSources.includes(source as AdminAllocationSource))
      return fail("Unknown AllocationSource.");
    query.allocationSource = source as AdminAllocationSource;
  }
  for (const [name, key] of [
    ["AutoRenew", "autoRenew"],
    ["CancelAtPeriodEnd", "cancelAtPeriodEnd"],
  ] as const) {
    const value = params.get(name);
    if (value === null) continue;
    if (value !== "true" && value !== "false")
      return fail(`${name} must be true or false.`);
    query[key] = value === "true";
  }
  for (const [name, key] of [
    ["CreatedFromUtc", "createdFromUtc"],
    ["CreatedToUtc", "createdToUtc"],
    ["CurrentPeriodFromUtc", "currentPeriodFromUtc"],
    ["CurrentPeriodToUtc", "currentPeriodToUtc"],
  ] as const) {
    const value = params.get(name);
    if (value === null) continue;
    if (!ISO_TIMESTAMP.test(value) || Number.isNaN(Date.parse(value)))
      return fail(`${name} must be an ISO 8601 timestamp.`);
    query[key] = value;
  }
  const cursor = params.get("Cursor");
  if (cursor !== null) {
    if (!CURSOR.test(cursor)) return fail("Invalid Cursor.");
    query.cursor = cursor;
  }
  const limit = params.get("Limit");
  if (limit !== null) {
    const value = Number(limit);
    if (!/^\d{1,3}$/.test(limit) || value < 1 || value > 100)
      return fail("Limit must be between 1 and 100.");
    query.limit = value;
  }
  return { ok: true, value: query };
}

export function parseHistoryLimit(url: string): Parsed<number | undefined> {
  const raw = new URL(url).searchParams.get("HistoryLimit");
  if (raw === null) return { ok: true, value: undefined };
  const value = Number(raw);
  return /^\d{1,3}$/.test(raw) && value >= 1 && value <= 200
    ? { ok: true, value }
    : fail("HistoryLimit must be between 1 and 200.");
}

export type SubscriptionActionBody = Readonly<{
  tenantId: string;
  reason?: string;
}>;

/** `{ tenantId, reason }` with a GUID tenant and a bounded, trimmed reason. */
export function parseSubscriptionActionBody(
  body: Record<string, unknown>,
  reasonRequired: boolean,
): Parsed<SubscriptionActionBody> {
  if (!isGuid(body.tenantId)) return fail("A tenant is required.");
  const reason =
    typeof body.reason === "string" ? body.reason.trim() : undefined;
  if (body.reason !== undefined && body.reason !== null && reason === undefined)
    return fail("Invalid reason.");
  if (reason && reason.length > adminSubscriptionReasonMaxLength)
    return fail("The reason is too long.");
  if (reasonRequired && !reason) return fail("A reason is required.");
  return {
    ok: true,
    value: { tenantId: body.tenantId, ...(reason ? { reason } : {}) },
  };
}

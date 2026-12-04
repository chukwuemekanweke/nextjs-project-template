import type { AdminOption } from "@/components/admin-patterns";
import { matchesDemoQuery } from "../admin-demo-shared/demo-list";
import {
  demoPlans,
  demoTenants,
  demoUsers,
} from "../admin-demo-shared/demo-seed";

/*
 * SAMPLE DATA for the published allocation demo (`/subscriptions/allocate`)
 * until CAF-FE-016 integrates the admin allocation API. The subscriptions
 * list and detail are live (CAF-FE-015) and never read this module.
 */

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

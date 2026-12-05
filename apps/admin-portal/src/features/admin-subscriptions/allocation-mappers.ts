import {
  adminPlanBillingIntervals,
  type AdminSubscriptionPlanResponse,
} from "@template/api-client/admin-subscription-plans";
import type { AdminUserListItem } from "@template/api-client/admin-users";
import type { AllocationPlan, AllocationUser } from "./allocation-model";

/*
 * Maps the admin plans and user directory reads into allocation choices.
 * Nothing is invented: a plan offers exactly the intervals it has prices
 * for, and a user is offered only through their stakeholder in the chosen
 * tenant.
 */

/** Active plans with the intervals their prices offer. */
export function toAllocationPlans(
  plans: readonly AdminSubscriptionPlanResponse[],
): AllocationPlan[] {
  const known: readonly string[] = adminPlanBillingIntervals;
  return plans
    .filter((plan) => plan.isActive)
    .map((plan) => ({
      id: plan.id,
      intervals: [
        ...new Set(
          plan.prices
            .map((price) => price.billingInterval)
            .filter((interval) => known.includes(interval)),
        ),
      ],
      name: plan.name,
    }))
    .filter((plan) => plan.intervals.length > 0);
}

/**
 * Users of `tenantId` that have a stakeholder in that tenant (the
 * allocation owner). Accounts without one cannot own a subscription.
 */
export function toAllocationUsers(
  items: readonly AdminUserListItem[],
  tenantId: string,
): AllocationUser[] {
  return items.flatMap((item) => {
    const stakeholder = item.stakeholder;
    if (!stakeholder || stakeholder.tenantId !== tenantId) return [];
    const name = `${stakeholder.firstName} ${stakeholder.lastName}`.trim();
    return [
      {
        email: item.email,
        name: name || item.email,
        stakeholderId: stakeholder.stakeholderId,
        tenantId: stakeholder.tenantId,
      },
    ];
  });
}

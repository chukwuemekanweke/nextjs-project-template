import { currencyMinorUnitDigits } from "@template/ui-core";
import type { AdminOption } from "@/components/admin-patterns";
import { demoPlans } from "../admin-demo-shared/demo-seed";
import type { AdminPlan, PlanSubmission } from "./plans-model";

/*
 * SAMPLE DATA for the published plans demo (`/plans`) until CAF-FE-014
 * enables real plan management. Plans are the shared sample plans that
 * sample subscriptions, allocations and invoices reference.
 */

export const plansDemoRows: readonly AdminPlan[] = demoPlans.map((plan) => ({
  code: plan.code,
  currencyCode: "NGN",
  description: plan.description,
  features: plan.features,
  id: plan.id,
  isActive: plan.isActive,
  name: plan.name,
  prices: [
    { billingInterval: "Monthly", price: plan.monthlyPrice },
    { billingInterval: "Yearly", price: plan.yearlyPrice },
  ],
  subscriberCount: plan.activeSubscribers,
}));

export const plansDemoCurrencyOptions: readonly AdminOption[] = [
  { label: "NGN", value: "NGN" },
  { label: "USD", value: "USD" },
];

/** Major-unit decimal text ("15000.50") as whole minor units. */
function toMinorUnits(amount: string, currencyCode: string): number {
  const digits = currencyMinorUnitDigits(currencyCode) ?? 2;
  const [whole = "0", fraction = ""] = amount.split(".");
  return Number(`${whole}${fraction.padEnd(digits, "0").slice(0, digits)}`);
}

/**
 * Applies a validated editor submission to a sample plan, locally. A new
 * plan gets a `demo-plan-local-*` id and no subscribers.
 */
export function applyDemoPlanSubmission(
  submission: PlanSubmission,
  existing: AdminPlan | undefined,
  newId: string,
): AdminPlan {
  return {
    code: existing?.code ?? submission.code,
    currencyCode: submission.currencyCode,
    description: submission.description,
    features: submission.features,
    id: existing?.id ?? newId,
    isActive: submission.isActive,
    name: submission.name,
    prices: submission.prices.map((price) => ({
      billingInterval: price.billingInterval,
      price: toMinorUnits(price.amount, submission.currencyCode),
    })),
    subscriberCount: existing?.subscriberCount ?? 0,
  };
}

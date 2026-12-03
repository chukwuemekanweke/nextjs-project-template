"use client";

import { useState } from "react";
import {
  DemoDataScope,
  SimulatedActionNotice,
} from "@/components/integration-status";
import {
  applyDemoPlanSubmission,
  plansDemoCurrencyOptions,
  plansDemoRows,
} from "./plans-demo-data";
import type { AdminPlan, PlanIntent } from "./plans-model";
import { PlansScreen } from "./plans-screen";

/**
 * Published plans page on sample data (CAF-FE-014 enables real plan
 * management). The editor drawer validates as it will live; a valid save
 * updates only this page's sample plans and says so. Nothing is sent to
 * the backend and reloading restores the sample plans.
 */
export function PlansDemo() {
  const [plans, setPlans] = useState<readonly AdminPlan[]>(plansDemoRows);
  const [notice, setNotice] = useState<string | null>(null);

  function save(intent: PlanIntent): boolean {
    if (intent.type === "update") {
      setPlans((current) =>
        current.map((plan) =>
          plan.id === intent.planId
            ? applyDemoPlanSubmission(intent.plan, plan, plan.id)
            : plan,
        ),
      );
      setNotice(
        `Sample plan updated for demonstration: ${intent.plan.name}. No real plan was changed.`,
      );
    } else {
      setPlans((current) => [
        ...current,
        applyDemoPlanSubmission(
          intent.plan,
          undefined,
          `demo-plan-local-${current.length + 1}`,
        ),
      ]);
      setNotice(
        `Sample plan created for demonstration: ${intent.plan.name}. No real plan was created.`,
      );
    }
    return true;
  }

  return (
    <DemoDataScope disclosure="Sample plans — changes stay on this page">
      <PlansScreen
        currencyOptions={{ options: plansDemoCurrencyOptions, state: "ready" }}
        notice={
          notice ? (
            <SimulatedActionNotice onDismiss={() => setNotice(null)}>
              {notice}
            </SimulatedActionNotice>
          ) : null
        }
        onSavePlan={save}
        state={{
          page: 1,
          pageSize: Math.max(plans.length, 1),
          rows: plans,
          state: "ready",
          totalItems: plans.length,
          totalPages: 1,
        }}
      />
    </DemoDataScope>
  );
}

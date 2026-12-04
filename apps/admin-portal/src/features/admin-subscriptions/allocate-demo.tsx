"use client";

import { useState } from "react";
import {
  DemoDataScope,
  SimulatedActionNotice,
} from "@/components/integration-status";
import {
  allocationDemoDurationOptions,
  allocationDemoPlanOptions,
  allocationDemoTenantOptions,
  allocationDemoUserResults,
} from "./allocate-demo-data";
import { AllocateScreen } from "./allocate-screen";
import type { AllocationIntent } from "./allocation-model";

/*
 * Published allocation page on sample data (CAF-FE-016 integrates the admin
 * allocation API). Confirming changes nothing and says so; nothing is sent
 * to the backend.
 */

export function AllocateDemo() {
  const [userResults, setUserResults] = useState<
    ReturnType<typeof allocationDemoUserResults> | undefined
  >(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  function allocate(intent: AllocationIntent) {
    const tenant = allocationDemoTenantOptions.find(
      (option) => option.value === intent.tenantId,
    );
    const plan = allocationDemoPlanOptions.find(
      (option) => option.value === intent.planId,
    );
    setNotice(
      `Sample allocation of ${plan?.label ?? "the plan"} to ${tenant?.label ?? "the tenant"} simulated for demonstration. No subscription was created.`,
    );
  }

  return (
    <DemoDataScope disclosure="Sample tenants and users — allocation is simulated">
      <AllocateScreen
        backHref="/subscriptions"
        durationOptions={{
          options: allocationDemoDurationOptions,
          state: "ready",
        }}
        notice={
          notice ? (
            <SimulatedActionNotice onDismiss={() => setNotice(null)}>
              {notice}
            </SimulatedActionNotice>
          ) : null
        }
        onAllocate={allocate}
        onUserSearch={(tenantId, query) =>
          setUserResults(allocationDemoUserResults(tenantId, query))
        }
        planOptions={{ options: allocationDemoPlanOptions, state: "ready" }}
        tenantOptions={{
          options: allocationDemoTenantOptions,
          state: "ready",
        }}
        userResults={
          userResults ? { options: userResults, state: "ready" } : undefined
        }
      />
    </DemoDataScope>
  );
}

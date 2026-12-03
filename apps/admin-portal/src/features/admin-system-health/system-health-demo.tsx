"use client";

import { DemoDataScope } from "@/components/integration-status";
import { systemHealthDemoModel } from "./system-health-demo-data";
import { SystemHealthScreen } from "./system-health-screen";

/**
 * Published system health on sample operational status. No health check
 * runs, so refresh is unavailable and says why.
 */
export function SystemHealthDemo() {
  return (
    <DemoDataScope disclosure="Sample operational status — not live monitoring">
      <SystemHealthScreen
        refreshAction={{
          reason:
            "Refresh is unavailable: these are sample values, not checks.",
          state: "unavailable",
        }}
        state={{ data: systemHealthDemoModel, state: "ready" }}
      />
    </DemoDataScope>
  );
}

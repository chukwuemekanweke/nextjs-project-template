"use client";

import { useMemo, useState } from "react";
import type { AdminRangePreset } from "@/components/admin-patterns";
import { DemoDataScope } from "@/components/integration-status";
import { AdminDashboard } from "./admin-dashboard";
import { adminDashboardDemoData } from "./admin-dashboard-demo-data";

/**
 * The published operations overview on sample data (CAF-FE-021 replaces
 * the source with live admin reads). The reporting period re-derives the
 * sample figures locally for the fixed demo window.
 */
export function AdminDashboardDemo() {
  const [preset, setPreset] = useState<AdminRangePreset>("30d");
  const data = useMemo(() => adminDashboardDemoData(preset), [preset]);
  return (
    <DemoDataScope disclosure="Sample figures — not live platform activity">
      <AdminDashboard data={data} onPeriodChange={setPreset} />
    </DemoDataScope>
  );
}

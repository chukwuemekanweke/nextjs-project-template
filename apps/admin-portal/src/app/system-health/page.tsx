import type { Metadata } from "next";
import { SystemHealthDemo } from "@/features/admin-system-health/system-health-demo";

export const metadata: Metadata = { title: "System health" };

// Integration status: demo (sample operational status; no monitoring source).
export default function SystemHealthPage() {
  return <SystemHealthDemo />;
}

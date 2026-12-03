import type { Metadata } from "next";
import { AuditDemo } from "@/features/admin-audit/audit-demo";

export const metadata: Metadata = { title: "Audit history" };

// Integration status: demo (synthetic events until CAF-FE-022).
export default function AuditPage() {
  return <AuditDemo />;
}

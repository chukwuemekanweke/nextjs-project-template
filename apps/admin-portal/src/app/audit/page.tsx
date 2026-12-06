import type { Metadata } from "next";
import { Suspense } from "react";
import { AuditLive } from "@/features/admin-audit/audit-live";

export const metadata: Metadata = { title: "Audit history" };

// Integration status: live (CAF-FE-022, administrative audit history).
export default function AuditPage() {
  return (
    <Suspense fallback={null}>
      <AuditLive />
    </Suspense>
  );
}

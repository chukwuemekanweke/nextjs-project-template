import type { Metadata } from "next";
import { Suspense } from "react";
import { ReferenceDataDemo } from "@/features/admin-reference-data/reference-data-demo";

export const metadata: Metadata = { title: "Reference data" };

// Integration status: demo (sample catalogue; no admin reference-data read).
export default function ReferenceDataPage() {
  return (
    <Suspense fallback={null}>
      <ReferenceDataDemo />
    </Suspense>
  );
}

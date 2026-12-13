import type { Metadata } from "next";
import { Suspense } from "react";
import { ReferenceDataLive } from "@/features/admin-reference-data/reference-data-live";

export const metadata: Metadata = { title: "Reference data" };

// Integration status: live (authenticated countries, languages and currencies).
export default function ReferenceDataPage() {
  return (
    <Suspense fallback={null}>
      <ReferenceDataLive />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerReceiptsLive } from "@/features/billing-documents/billing-documents-live";

export const metadata: Metadata = { title: "Receipts" };

export default function ReceiptsPage() {
  return (
    <Suspense fallback={null}>
      <CustomerReceiptsLive />
    </Suspense>
  );
}

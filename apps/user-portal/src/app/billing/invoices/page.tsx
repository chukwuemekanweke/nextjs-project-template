import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerInvoicesLive } from "@/features/billing-documents/billing-documents-live";

export const metadata: Metadata = { title: "Invoices" };

export default function InvoicesPage() {
  return (
    <Suspense fallback={null}>
      <CustomerInvoicesLive />
    </Suspense>
  );
}

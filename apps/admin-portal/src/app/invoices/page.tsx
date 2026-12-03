import type { Metadata } from "next";
import { Suspense } from "react";
import { InvoicesDemo } from "@/features/admin-invoices/invoices-demo";

export const metadata: Metadata = { title: "Invoices & receipts" };

// Integration status: demo (sample documents; no backend capability, BE-DS-007).
export default function InvoicesPage() {
  return (
    <Suspense fallback={null}>
      <InvoicesDemo />
    </Suspense>
  );
}

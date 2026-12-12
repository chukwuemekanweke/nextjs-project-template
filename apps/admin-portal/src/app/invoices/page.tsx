import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminInvoicesLive } from "@/features/admin-invoices/admin-invoices-live";

export const metadata: Metadata = { title: "Invoices & receipts" };

export default function InvoicesPage() {
  return (
    <Suspense fallback={null}>
      <AdminInvoicesLive />
    </Suspense>
  );
}

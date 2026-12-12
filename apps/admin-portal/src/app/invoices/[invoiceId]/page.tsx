import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminInvoiceDetailLive } from "@/features/admin-invoices/admin-invoices-live";

export const metadata: Metadata = { title: "Invoice details" };

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const { invoiceId } = await params;
  return (
    <Suspense fallback={null}>
      <AdminInvoiceDetailLive invoiceId={invoiceId} />
    </Suspense>
  );
}

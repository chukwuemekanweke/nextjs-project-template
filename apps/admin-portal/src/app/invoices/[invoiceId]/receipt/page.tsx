import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminInvoiceReceiptLive } from "@/features/admin-invoices/admin-invoices-live";

export const metadata: Metadata = { title: "Receipt" };

export default async function InvoiceReceiptPage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const { invoiceId } = await params;
  return (
    <Suspense fallback={null}>
      <AdminInvoiceReceiptLive invoiceId={invoiceId} />
    </Suspense>
  );
}

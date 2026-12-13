import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerInvoiceDetailLive } from "@/features/billing-documents/billing-documents-live";

export const metadata: Metadata = { title: "Invoice details" };

export default async function InvoicePage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const { invoiceId } = await params;
  return (
    <Suspense fallback={null}>
      <CustomerInvoiceDetailLive invoiceId={invoiceId} />
    </Suspense>
  );
}

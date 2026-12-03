import type { Metadata } from "next";
import { InvoiceDetailDemo } from "@/features/admin-invoices/invoices-demo";

export const metadata: Metadata = { title: "Invoice details" };

// Integration status: demo (sample documents; no backend capability, BE-DS-007).
export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const { invoiceId } = await params;
  return <InvoiceDetailDemo invoiceId={invoiceId} />;
}

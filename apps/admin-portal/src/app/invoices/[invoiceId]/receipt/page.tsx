import type { Metadata } from "next";
import { InvoiceReceiptDemo } from "@/features/admin-invoices/invoices-demo";

export const metadata: Metadata = { title: "Receipt" };

// Integration status: demo (sample documents; no backend capability, BE-DS-007).
export default async function InvoiceReceiptPage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const { invoiceId } = await params;
  return <InvoiceReceiptDemo invoiceId={invoiceId} />;
}

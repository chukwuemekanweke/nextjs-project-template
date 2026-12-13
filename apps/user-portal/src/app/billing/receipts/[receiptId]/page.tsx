import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerReceiptDetailLive } from "@/features/billing-documents/billing-documents-live";

export const metadata: Metadata = { title: "Receipt details" };

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ receiptId: string }>;
}) {
  const { receiptId } = await params;
  return (
    <Suspense fallback={null}>
      <CustomerReceiptDetailLive receiptId={receiptId} />
    </Suspense>
  );
}

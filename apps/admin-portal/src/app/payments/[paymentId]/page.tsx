import { Suspense } from "react";
import { AdminPaymentDetailLive } from "@/features/admin-payments/admin-payments-live";

export default async function PaymentDetailPage({
  params,
}: {
  params: Promise<{ paymentId: string }>;
}) {
  const { paymentId } = await params;
  return (
    <Suspense fallback={null}>
      <AdminPaymentDetailLive paymentId={paymentId} />
    </Suspense>
  );
}

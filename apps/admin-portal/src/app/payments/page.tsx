import { Suspense } from "react";
import { AdminPaymentsLive } from "@/features/admin-payments/admin-payments-live";

export default function PaymentsPage() {
  return (
    <Suspense fallback={null}>
      <AdminPaymentsLive />
    </Suspense>
  );
}

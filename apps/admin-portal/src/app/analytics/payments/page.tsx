import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentAnalyticsLive } from "@/features/admin-payment-analytics/payment-analytics-live";

export const metadata: Metadata = { title: "Payment analytics" };

// Integration status: live (CAF-FE-013, admin payment analytics reads).
export default function PaymentAnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <PaymentAnalyticsLive />
    </Suspense>
  );
}

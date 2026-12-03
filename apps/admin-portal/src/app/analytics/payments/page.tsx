import type { Metadata } from "next";
import { PaymentAnalyticsDemo } from "@/features/admin-payment-analytics/payment-analytics-demo";

export const metadata: Metadata = { title: "Payment analytics" };

// Integration status: demo (sample data until CAF-FE-013).
export default function PaymentAnalyticsPage() {
  return <PaymentAnalyticsDemo />;
}

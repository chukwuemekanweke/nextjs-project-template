import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionsDemo } from "@/features/admin-subscriptions/subscriptions-demo";

export const metadata: Metadata = { title: "Subscriptions" };

// Integration status: demo (sample data until CAF-FE-015).
export default function SubscriptionsPage() {
  return (
    <Suspense fallback={null}>
      <SubscriptionsDemo />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionsLive } from "@/features/admin-subscriptions/subscriptions-live";

export const metadata: Metadata = { title: "Subscriptions" };

// Integration status: live (CAF-FE-015, admin subscription management).
export default function SubscriptionsPage() {
  return (
    <Suspense fallback={null}>
      <SubscriptionsLive />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionAnalyticsLive } from "@/features/admin-subscription-analytics/subscription-analytics-live";

export const metadata: Metadata = { title: "Subscription analytics" };

// Integration status: live (CAF-FE-017, admin subscription analytics reads).
export default function SubscriptionAnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <SubscriptionAnalyticsLive />
    </Suspense>
  );
}

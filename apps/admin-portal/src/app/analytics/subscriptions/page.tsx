import type { Metadata } from "next";
import { SubscriptionAnalyticsDemo } from "@/features/admin-subscription-analytics/subscription-analytics-demo";

export const metadata: Metadata = { title: "Subscription analytics" };

// Integration status: demo (sample data until CAF-FE-017).
export default function SubscriptionAnalyticsPage() {
  return <SubscriptionAnalyticsDemo />;
}

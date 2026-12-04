import type { Metadata } from "next";
import { SubscriptionDetailLive } from "@/features/admin-subscriptions/subscriptions-live";

export const metadata: Metadata = { title: "Subscription details" };

// Integration status: live (CAF-FE-015, admin subscription management).
export default async function SubscriptionDetailPage({
  params,
}: {
  params: Promise<{ subscriptionId: string }>;
}) {
  const { subscriptionId } = await params;
  return (
    <SubscriptionDetailLive
      key={subscriptionId}
      subscriptionId={subscriptionId}
    />
  );
}

import type { Metadata } from "next";
import { SubscriptionDetailDemo } from "@/features/admin-subscriptions/subscriptions-demo";

export const metadata: Metadata = { title: "Subscription details" };

// Integration status: demo (sample data until CAF-FE-015).
export default async function SubscriptionDetailPage({
  params,
}: {
  params: Promise<{ subscriptionId: string }>;
}) {
  const { subscriptionId } = await params;
  return (
    <SubscriptionDetailDemo
      key={subscriptionId}
      subscriptionId={subscriptionId}
    />
  );
}

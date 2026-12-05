import type { Metadata } from "next";
import { SubscriptionDetailLive } from "@/features/admin-subscriptions/subscriptions-live";

export const metadata: Metadata = { title: "Subscription details" };

// Integration status: live (CAF-FE-015, admin subscription management).
export default async function SubscriptionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ subscriptionId: string }>;
  searchParams: Promise<{ allocation?: string | string[] }>;
}) {
  const { subscriptionId } = await params;
  const { allocation } = await searchParams;
  return (
    <SubscriptionDetailLive
      allocation={
        allocation === "created" || allocation === "replayed"
          ? allocation
          : undefined
      }
      key={subscriptionId}
      subscriptionId={subscriptionId}
    />
  );
}

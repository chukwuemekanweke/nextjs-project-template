import type { Metadata } from "next";
import { AllocateLive } from "@/features/admin-subscriptions/allocate-live";

export const metadata: Metadata = { title: "Allocate subscription" };

// Integration status: live (CAF-FE-016, admin subscription allocation).
export default function AllocateSubscriptionPage() {
  return <AllocateLive />;
}

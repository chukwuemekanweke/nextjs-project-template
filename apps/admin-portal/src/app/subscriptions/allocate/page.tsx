import type { Metadata } from "next";
import { AllocateDemo } from "@/features/admin-subscriptions/allocate-demo";

export const metadata: Metadata = { title: "Allocate subscription" };

// Integration status: demo (simulated allocation until CAF-FE-016).
export default function AllocateSubscriptionPage() {
  return <AllocateDemo />;
}

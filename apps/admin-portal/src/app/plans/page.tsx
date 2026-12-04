import type { Metadata } from "next";
import { PlansLive } from "@/features/admin-plans/plans-live";

export const metadata: Metadata = { title: "Plans" };

// Integration status: live (CAF-FE-014, admin subscription plan management).
export default function PlansPage() {
  return <PlansLive />;
}

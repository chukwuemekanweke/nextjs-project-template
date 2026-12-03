import type { Metadata } from "next";
import { PlansDemo } from "@/features/admin-plans/plans-demo";

export const metadata: Metadata = { title: "Plans" };

// Integration status: demo (sample data until CAF-FE-014).
export default function PlansPage() {
  return <PlansDemo />;
}

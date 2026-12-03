import type { Metadata } from "next";
import { ProvidersDemo } from "@/features/admin-providers/providers-demo";

export const metadata: Metadata = { title: "Providers" };

// Integration status: demo (sample data until CAF-FE-023).
export default function ProvidersPage() {
  return <ProvidersDemo />;
}

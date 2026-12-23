import type { Metadata } from "next";
import { ProvidersLive } from "@/features/admin-providers/providers-live";

export const metadata: Metadata = { title: "Providers" };

export default function ProvidersPage() {
  return <ProvidersLive />;
}

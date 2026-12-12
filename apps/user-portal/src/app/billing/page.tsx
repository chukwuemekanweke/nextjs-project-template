import type { Metadata } from "next";
import { branding } from "@/config/env";
import { firstSearchParameter } from "@/lib/billing-display";
import { portalName } from "@/lib/portal";
import { BillingOverview } from "./billing-overview";

export const metadata: Metadata = { title: "Billing" };

export default async function BillingPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ cursor?: string | string[] }> }>) {
  const cursor = firstSearchParameter((await searchParams).cursor);

  return (
    <BillingOverview
      eyebrow={portalName}
      cursor={cursor}
      supportEmail={branding.supportEmail}
    />
  );
}

import type { Metadata } from "next";
import { ExportRedemption } from "@/features/billing-documents/export-redemption";

export const metadata: Metadata = { title: "Export download" };

export default async function ExportPage({
  params,
}: Readonly<{ params: Promise<{ exportId: string }> }>) {
  const { exportId } = await params;
  return <ExportRedemption key={exportId} exportId={exportId} />;
}

import type { Metadata } from "next";
import { RoleEditDemo } from "@/features/admin-roles/roles-demo";

export const metadata: Metadata = { title: "Role details" };

// Integration status: demo (sample data; no role API, DR-073).
export default async function RolePage({
  params,
}: {
  params: Promise<{ roleId: string }>;
}) {
  const { roleId } = await params;
  return <RoleEditDemo roleId={roleId} />;
}

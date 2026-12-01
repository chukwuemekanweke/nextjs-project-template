import type { Metadata } from "next";
import { AdminUserDetailLive } from "@/features/admin-users/admin-users-live";

export const metadata: Metadata = { title: "User details" };

export default async function UserPage({
  params,
}: Readonly<{ params: Promise<{ userId: string }> }>) {
  const { userId } = await params;
  return <AdminUserDetailLive userId={userId} />;
}

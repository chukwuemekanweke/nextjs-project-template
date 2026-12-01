import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminUsersLive } from "@/features/admin-users/admin-users-live";

export const metadata: Metadata = { title: "Users" };

export default function UsersPage() {
  return (
    <Suspense fallback={null}>
      <AdminUsersLive />
    </Suspense>
  );
}

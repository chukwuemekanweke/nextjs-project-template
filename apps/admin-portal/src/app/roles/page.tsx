import type { Metadata } from "next";
import { RolesDemo } from "@/features/admin-roles/roles-demo";

export const metadata: Metadata = { title: "Roles & permissions" };

// Integration status: demo (sample data; no role API, DR-073).
export default function RolesPage() {
  return <RolesDemo />;
}

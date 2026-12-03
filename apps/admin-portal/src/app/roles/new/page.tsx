import type { Metadata } from "next";
import { NewRoleDemo } from "@/features/admin-roles/roles-demo";

export const metadata: Metadata = { title: "New role" };

// Integration status: demo (sample data; no role API, DR-073).
export default function NewRolePage() {
  return <NewRoleDemo />;
}

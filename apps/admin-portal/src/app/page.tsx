import type { Metadata } from "next";
import { AdminDashboardDemo } from "./_dashboard/admin-dashboard-demo";

export const metadata: Metadata = { title: "Operations overview" };

// Integration status: demo (sample data until CAF-FE-021).
export default function Home() {
  return <AdminDashboardDemo />;
}

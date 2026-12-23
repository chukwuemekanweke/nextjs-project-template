import type { Metadata } from "next";
import { AdminDashboardLive } from "./_dashboard/admin-dashboard-live";

export const metadata: Metadata = { title: "Operations overview" };

export default function Home() {
  return <AdminDashboardLive />;
}

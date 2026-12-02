import { Suspense } from "react";
import { ActiveUserAnalyticsLive } from "@/features/admin-active-user-analytics/active-user-analytics-live";

export default function ActiveUserAnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <ActiveUserAnalyticsLive />
    </Suspense>
  );
}

import { Suspense } from "react";
import { RegistrationAnalyticsLive } from "@/features/admin-registration-analytics/registration-analytics-live";

export default function RegistrationAnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <RegistrationAnalyticsLive />
    </Suspense>
  );
}

import { Suspense } from "react";
import { AdminKycLive } from "@/features/admin-kyc/admin-kyc-live";
export default function KycPage() {
  return (
    <Suspense fallback={null}>
      <AdminKycLive />
    </Suspense>
  );
}

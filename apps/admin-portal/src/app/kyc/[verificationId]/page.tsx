import { AdminKycDetailLive } from "@/features/admin-kyc/admin-kyc-live";
export default async function KycDetailPage({
  params,
}: {
  params: Promise<{ verificationId: string }>;
}) {
  const { verificationId } = await params;
  return <AdminKycDetailLive verificationId={verificationId} />;
}

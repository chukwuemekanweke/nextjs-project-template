"use client";
import { useExportRedemption } from "@template/api-react/exports";
import { ExportDownload } from "@template/dashboard-ui";
import { useCurrentPermissions } from "@template/api-react/authentication";
import { adminAccessState } from "@/components/admin-access-state";
import { supportReference } from "@/components/admin-patterns";
export function ExportRedemption({ exportId }: { exportId: string }) {
  const redemption = useExportRedemption(exportId, supportReference);
  const type = redemption.report?.exportType;
  const pdf = type === "InvoicePdf" || type === "ReceiptPdf";
  const access = adminAccessState(useCurrentPermissions({ enabled: false }));
  const required = pdf
    ? "financial-documents.read"
    : type === "AdministrativeAudit"
      ? "audit.export"
      : null;
  // Without a snapshot, rely on the backend's separate status and download checks.
  const blocked =
    !required ||
    access.status === "revoked" ||
    ("snapshot" in access && !access.snapshot.permissions.includes(required));
  return <ExportDownload authorized={!blocked} redemption={redemption} />;
}

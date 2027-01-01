"use client";
import { useExportRedemption } from "@template/api-react/exports";
import { ExportDownload } from "@template/dashboard-ui";
import { useCurrentPermissions } from "@template/api-react/authentication";
import { supportReference } from "@/components/admin-patterns";
export function ExportRedemption({ exportId }: { exportId: string }) {
  const redemption = useExportRedemption(exportId, supportReference);
  const type = redemption.report?.exportType;
  const pdf = type === "InvoicePdf" || type === "ReceiptPdf";
  const permissions = useCurrentPermissions({ enabled: false }).data;
  const authorized =
    permissions?.isAdminPortalEligible === true &&
    (pdf
      ? permissions.permissions.includes("financial-documents.read")
      : type === "AdministrativeAudit" &&
        permissions.permissions.includes("audit.export"));
  return <ExportDownload authorized={authorized} redemption={redemption} />;
}

"use client";
import { useExportRedemption } from "@template/api-react/exports";
import { ExportDownload } from "@template/dashboard-ui";

export function ExportRedemption({ exportId }: { exportId: string }) {
  const redemption = useExportRedemption(exportId);
  const type = redemption.report?.exportType;
  const pdf = type === "InvoicePdf" || type === "ReceiptPdf";
  const authorized = pdf;
  return <ExportDownload authorized={authorized} redemption={redemption} />;
}

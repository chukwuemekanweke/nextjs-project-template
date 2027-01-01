export const exportStatuses = [
  "Pending",
  "Processing",
  "Completed",
  "Failed",
  "Expired",
] as const;
export type ExportStatus = (typeof exportStatuses)[number];

export type ExportResponse = {
  exportId: string;
  exportType:
    "AdministrativeAudit" | "InvoicePdf" | "ReceiptPdf" | (string & {});
  status: ExportStatus | (string & {});
  fileName: string | null;
  contentType: string | null;
  fileSizeInBytes: number | null;
  recordCount: number | null;
  requestedAtUtc: string;
  completedAtUtc: string | null;
  expiresAtUtc: string | null;
  failureCode: string | null;
};

export type FinancialDocumentExportAcceptedResponse = Pick<
  ExportResponse,
  "exportId" | "status"
>;

export type ExportPath = { exportId: string };

export const exportsOperations = {
  get: { method: "GET", path: "/api/v1/exports/{exportId}" },
} as const;

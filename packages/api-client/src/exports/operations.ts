import { ApiError } from "../client";
import { isUuid } from "../client/uuid";
import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  exportsOperations,
  type ExportPath,
  type ExportResponse,
} from "./contracts";

export const getExport = async (
  transport: ApiTransport,
  pathParams: ExportPath,
  options?: ApiOperationOptions,
) => {
  const report = await transport.request<ExportResponse>({
    ...exportsOperations.get,
    ...options,
    jsonOnly: true,
    pathParams,
  });
  if (
    !isUuid(report?.exportId) ||
    report.exportId.toLowerCase() !== pathParams.exportId.toLowerCase() ||
    typeof report.exportType !== "string" ||
    typeof report.status !== "string" ||
    (report.fileName != null && typeof report.fileName !== "string") ||
    (report.recordCount != null && typeof report.recordCount !== "number") ||
    (report.expiresAtUtc != null &&
      (typeof report.expiresAtUtc !== "string" ||
        !Number.isFinite(Date.parse(report.expiresAtUtc))))
  )
    throw new ApiError({
      kind: "unexpected",
      code: "invalid_response",
      status: 502,
      safeMessage: "Invalid export status response.",
    });
  const {
    exportId,
    exportType,
    status,
    fileName,
    contentType,
    fileSizeInBytes,
    recordCount,
    requestedAtUtc,
    completedAtUtc,
    expiresAtUtc,
    failureCode,
  } = report;
  return {
    exportId,
    exportType,
    status,
    fileName,
    contentType,
    fileSizeInBytes,
    recordCount,
    requestedAtUtc,
    completedAtUtc,
    expiresAtUtc,
    failureCode:
      typeof failureCode === "string" &&
      /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(failureCode)
        ? failureCode
        : null,
  };
};

/** Portal BFF representation of the private download redirect. */
export const getExportDownloadDestination = (
  transport: ApiTransport,
  pathParams: ExportPath,
  signal?: AbortSignal,
) =>
  transport.request<{ location: string }>({
    method: "GET",
    path: "/api/v1/exports/{exportId}/download",
    pathParams,
    signal,
    jsonOnly: true,
    headers: { Accept: "application/json" },
  });

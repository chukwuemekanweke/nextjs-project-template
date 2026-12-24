import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  exportsOperations,
  type ExportPath,
  type ExportResponse,
} from "./contracts";

export const getExport = (
  transport: ApiTransport,
  pathParams: ExportPath,
  options?: ApiOperationOptions,
) =>
  transport.request<ExportResponse>({
    ...exportsOperations.get,
    ...options,
    pathParams,
  });

/** Admin BFF representation of the private download redirect. */
export const getExportDownloadDestination = (
  transport: ApiTransport,
  pathParams: ExportPath,
) =>
  transport.request<{ location: string }>({
    method: "GET",
    path: "/api/v1/exports/{exportId}/download",
    pathParams,
    headers: { Accept: "application/json" },
  });

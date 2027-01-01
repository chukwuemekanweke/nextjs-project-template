import type { ApiOperationOptions, ApiTransport } from "../client";
import type { ExportPath } from "./contracts";
import { getExport, getExportDownloadDestination } from "./operations";

export function createExportsClient(transport: ApiTransport) {
  return {
    get: (path: ExportPath, options?: ApiOperationOptions) =>
      getExport(transport, path, options),
    getDownloadDestination: (path: ExportPath, signal?: AbortSignal) =>
      getExportDownloadDestination(transport, path, signal),
  };
}

export type ExportsClient = ReturnType<typeof createExportsClient>;

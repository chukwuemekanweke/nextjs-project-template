import type { ApiOperationOptions, ApiTransport } from "../client";
import type { ExportPath } from "./contracts";
import { getExport } from "./operations";

export function createExportsClient(transport: ApiTransport) {
  return {
    get: (path: ExportPath, options?: ApiOperationOptions) =>
      getExport(transport, path, options),
  };
}

export type ExportsClient = ReturnType<typeof createExportsClient>;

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

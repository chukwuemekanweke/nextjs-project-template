import {
  ApiError,
  type ApiTransport,
  type ApiOperationOptions,
} from "../client";
import { isUuid } from "../client/uuid";
import type { FinancialDocumentExportAcceptedResponse } from "../exports/contracts";

export async function requestPdf(
  transport: ApiTransport,
  operation: { method: "POST"; path: string },
  pathParams: { invoiceId: string } | { receiptId: string },
  key: string,
  options?: ApiOperationOptions,
) {
  const id =
    "invoiceId" in pathParams ? pathParams.invoiceId : pathParams.receiptId;
  if (!isUuid(id) || !isUuid(key))
    throw new ApiError({
      kind: "validation",
      status: 400,
      safeMessage: "Invalid document or request identifier.",
    });
  let accepted = false;
  const headers = new Headers(options?.headers);
  headers.set("Idempotency-Key", key);
  const result =
    await transport.request<FinancialDocumentExportAcceptedResponse>({
      ...options,
      ...operation,
      jsonOnly: true,
      pathParams,
      headers,
      onResponse(response) {
        accepted = response.status === 202;
        options?.onResponse?.(response);
      },
    });
  if (
    !accepted ||
    !isUuid(result?.exportId) ||
    typeof result.status !== "string" ||
    !result.status.trim()
  )
    throw new ApiError({
      kind: "unexpected",
      code: "invalid_response",
      status: 502,
      safeMessage: "Invalid PDF request response.",
    });
  return { exportId: result.exportId, status: result.status };
}

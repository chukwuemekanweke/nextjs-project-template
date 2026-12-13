import { getCustomerReceiptDetail } from "@template/api-client/financial-documents";
import { apiRouteError, notFoundProblem } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import {
  isDocumentId,
  privateError,
  privateJson,
} from "../../financial-document-request";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ receiptId: string }> },
) {
  const { receiptId } = await params;
  if (!isDocumentId(receiptId)) return privateError(notFoundProblem());
  try {
    return privateJson(
      await getCustomerReceiptDetail(await createAppServerApiClient(), {
        receiptId,
      }),
    );
  } catch (error) {
    return privateError(apiRouteError(error));
  }
}

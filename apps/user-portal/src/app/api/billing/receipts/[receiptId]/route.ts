import {
  getCustomerReceiptDetail,
  isSubscriptionReceiptSource,
} from "@template/api-client/financial-documents";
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
    const receipt = await getCustomerReceiptDetail(
      await createAppServerApiClient(),
      { receiptId },
    );
    // Subscription documents are this feature's boundary. Reject wallet and
    // future sources before any unsupported payload can reach the browser.
    if (!isSubscriptionReceiptSource(receipt.source)) {
      return privateError(notFoundProblem());
    }
    return privateJson(receipt);
  } catch (error) {
    return privateError(apiRouteError(error));
  }
}

import { getCustomerInvoiceDetail } from "@template/api-client/financial-documents";
import { apiRouteError, notFoundProblem } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import {
  isDocumentId,
  privateError,
  privateJson,
} from "../../financial-document-request";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ invoiceId: string }> },
) {
  const { invoiceId } = await params;
  if (!isDocumentId(invoiceId)) return privateError(notFoundProblem());
  try {
    return privateJson(
      await getCustomerInvoiceDetail(await createAppServerApiClient(), {
        invoiceId,
      }),
    );
  } catch (error) {
    return privateError(apiRouteError(error));
  }
}

import { notFoundProblem } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import {
  isDocumentId,
  privateResponse,
  readFinancialDocuments,
} from "../../financial-document-request";

/* One invoice by id (`financial-documents.read`); a malformed id is a 404. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ invoiceId: string }> },
) {
  const { invoiceId } = await params;
  if (!isDocumentId(invoiceId)) return privateResponse(notFoundProblem());
  return readFinancialDocuments(async () =>
    (await createAppServerApiClient()).adminFinancialDocuments.invoiceDetail({
      invoiceId,
    }),
  );
}

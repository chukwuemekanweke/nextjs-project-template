import { notFoundProblem } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import {
  isDocumentId,
  privateResponse,
  readFinancialDocuments,
} from "../../financial-document-request";

/* One receipt by its own id (`financial-documents.read`); a malformed id is a 404. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ receiptId: string }> },
) {
  const { receiptId } = await params;
  if (!isDocumentId(receiptId)) return privateResponse(notFoundProblem());
  return readFinancialDocuments(async () =>
    (await createAppServerApiClient()).adminFinancialDocuments.receiptDetail({
      receiptId,
    }),
  );
}

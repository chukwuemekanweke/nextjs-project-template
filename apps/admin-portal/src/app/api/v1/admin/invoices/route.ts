import { createAppServerApiClient } from "@/lib/server-api";
import {
  invalidFiltersResponse,
  parseAdminInvoicesQuery,
  readFinancialDocuments,
} from "../financial-document-request";

/*
 * Same-origin BFF for the administrative invoice list (CAF-FE-029). The
 * access token stays in the server cookie; only validated, documented
 * filters are forwarded; the backend authorizes `financial-documents.read`
 * and its status codes and problem bodies pass through.
 */
export async function GET(request: Request) {
  const parsed = parseAdminInvoicesQuery(request.url);
  if (!parsed.ok) {
    return invalidFiltersResponse("Invalid invoice filters.", parsed.errors);
  }
  return readFinancialDocuments(async () =>
    (await createAppServerApiClient()).adminFinancialDocuments.listInvoices(
      parsed.value,
    ),
  );
}

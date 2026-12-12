import { createAppServerApiClient } from "@/lib/server-api";
import {
  invalidFiltersResponse,
  parseAdminReceiptsQuery,
  readFinancialDocuments,
} from "../financial-document-request";

/*
 * Same-origin BFF for the administrative receipt list (CAF-FE-029). Only
 * validated, documented filters are forwarded; the backend authorizes
 * `financial-documents.read` and its problems pass through.
 */
export async function GET(request: Request) {
  const parsed = parseAdminReceiptsQuery(request.url);
  if (!parsed.ok) {
    return invalidFiltersResponse("Invalid receipt filters.", parsed.errors);
  }
  return readFinancialDocuments(async () =>
    (await createAppServerApiClient()).adminFinancialDocuments.listReceipts(
      parsed.value,
    ),
  );
}

import { listCustomerInvoices } from "@template/api-client/financial-documents";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import {
  parseCustomerInvoicesQuery,
  privateError,
  privateJson,
} from "../financial-document-request";

export async function GET(request: Request) {
  const parsed = parseCustomerInvoicesQuery(request);
  if (!parsed.ok) return parsed.response;
  try {
    return privateJson(
      await listCustomerInvoices(
        await createAppServerApiClient(),
        parsed.value,
      ),
    );
  } catch (error) {
    return privateError(apiRouteError(error));
  }
}

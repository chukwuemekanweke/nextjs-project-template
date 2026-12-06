import { apiRouteError, invalidRequestProblem } from "@/lib/api-route-error";
import { noStoreJson } from "@/lib/no-store-json";
import { createAppServerApiClient } from "@/lib/server-api";
import { parseAuditLogQuery } from "./audit-log-request";

/*
 * Same-origin BFF for the administrative audit journal (CAF-FE-022). The
 * access token stays in the server cookie; only validated, documented
 * filters are forwarded; the backend authorizes `audit.read` and its
 * status codes and problem bodies pass through. Responses name
 * administrators and are never cached or shared (`no-store, private`).
 * The CSV export endpoint is intentionally not proxied (FE-EXPORT-01).
 */
export async function GET(request: Request) {
  const parsed = parseAuditLogQuery(request.url);
  if (!parsed.ok) {
    return withNoStore(
      invalidRequestProblem("Invalid audit history filters.", parsed.errors),
    );
  }
  try {
    const client = await createAppServerApiClient();
    return noStoreJson(await client.adminAuditLogs.list(parsed.value));
  } catch (error) {
    return withNoStore(apiRouteError(error));
  }
}

function withNoStore(response: Response): Response {
  response.headers.set("Cache-Control", "no-store, private");
  return response;
}

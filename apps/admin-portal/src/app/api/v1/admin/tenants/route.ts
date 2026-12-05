import { invalidRequestResponse } from "@/lib/admin-step-up";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { parseTenantQuery } from "./tenant-request";

/*
 * Same-origin BFF for the read-only admin tenant directory (CAF-FE-016).
 * The backend authorizes subscriptions.allocate and its status codes pass
 * through. No sample tenants are ever substituted.
 */

export async function GET(request: Request) {
  const parsed = parseTenantQuery(request.url);
  if (!parsed.ok) return invalidRequestResponse(parsed.title);
  try {
    const client = await createAppServerApiClient();
    return Response.json(await client.adminTenants.list(parsed.value));
  } catch (error) {
    return apiRouteError(error);
  }
}

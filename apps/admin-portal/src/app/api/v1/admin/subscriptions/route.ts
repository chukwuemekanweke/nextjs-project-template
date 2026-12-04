import { apiRouteError } from "@/lib/api-route-error";
import { invalidRequestResponse } from "@/lib/admin-step-up";
import { createAppServerApiClient } from "@/lib/server-api";
import { parseSubscriptionListQuery } from "./subscription-request";

/*
 * Same-origin BFF for the admin subscriptions list. Only validated,
 * documented filters are forwarded; the backend authorizes
 * subscriptions.read and its status codes pass through.
 */
export async function GET(request: Request) {
  const parsed = parseSubscriptionListQuery(request.url);
  if (!parsed.ok) return invalidRequestResponse(parsed.title);
  try {
    const client = await createAppServerApiClient();
    return Response.json(await client.adminSubscriptions.list(parsed.value));
  } catch (error) {
    return apiRouteError(error);
  }
}

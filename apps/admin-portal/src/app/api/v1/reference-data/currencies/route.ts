import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

/*
 * Same-origin BFF for the recognized-currency directory (any signed-in
 * administrator with an active session). Used by report currency filters;
 * the backend's 401/403 pass through and nothing is substituted.
 */
export async function GET() {
  try {
    return Response.json(
      await (await createAppServerApiClient()).referenceData.getCurrencies(),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

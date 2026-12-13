import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

/** Authenticated admin BFF for the backend's enabled-country catalogue. */
export async function GET() {
  try {
    return Response.json(
      await (await createAppServerApiClient()).referenceData.getCountries(),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

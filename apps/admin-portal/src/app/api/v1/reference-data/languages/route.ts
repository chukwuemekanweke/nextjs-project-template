import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

/** Authenticated admin BFF for the backend's supported-language catalogue. */
export async function GET() {
  try {
    return Response.json(
      await (await createAppServerApiClient()).referenceData.getLanguages(),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

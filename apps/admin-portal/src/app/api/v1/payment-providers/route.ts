import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

export async function GET() {
  try {
    return Response.json(
      await (await createAppServerApiClient()).adminPayments.providers(),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

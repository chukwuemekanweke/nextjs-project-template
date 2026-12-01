import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    return Response.json(
      await (
        await createAppServerApiClient()
      ).adminUsers.getRoles(await params),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

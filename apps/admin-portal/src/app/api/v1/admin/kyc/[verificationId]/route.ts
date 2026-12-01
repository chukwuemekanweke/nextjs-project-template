import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ verificationId: string }> },
) {
  try {
    return Response.json(
      await (await createAppServerApiClient()).adminKyc.detail(await params),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

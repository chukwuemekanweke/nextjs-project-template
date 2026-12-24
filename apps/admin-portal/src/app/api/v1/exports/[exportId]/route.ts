import { isUuid } from "@template/api-client";
import { apiRouteError, notFoundProblem } from "@/lib/api-route-error";
import { noStoreJson } from "@/lib/no-store-json";
import { createAppServerApiClient } from "@/lib/server-api";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ exportId: string }> },
) {
  const { exportId } = await params;
  if (!isUuid(exportId)) return notFoundProblem();
  try {
    const result = await (
      await createAppServerApiClient()
    ).exports.get({ exportId });
    return noStoreJson(result);
  } catch (error) {
    return apiRouteError(error);
  }
}

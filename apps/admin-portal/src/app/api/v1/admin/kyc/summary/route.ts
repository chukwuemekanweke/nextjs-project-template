import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
export async function GET(request: Request) {
  try {
    const p = new URL(request.url).searchParams;
    return Response.json(
      await (
        await createAppServerApiClient()
      ).adminKyc.summary({ providerKey: p.get("ProviderKey") || undefined }),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

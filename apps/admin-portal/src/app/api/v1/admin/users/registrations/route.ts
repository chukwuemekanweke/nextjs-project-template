import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
export async function GET(request: Request) {
  try {
    const p = new URL(request.url).searchParams;
    return Response.json(
      await (
        await createAppServerApiClient()
      ).adminRegistrationAnalytics.users({
        from: p.get("From") || undefined,
        page: Number(p.get("Page")) || 1,
        pageSize: Number(p.get("PageSize")) || 20,
        to: p.get("To") || undefined,
      }),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

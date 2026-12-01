import type { AdminKycListQuery } from "@template/api-client/admin-kyc";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
export async function GET(request: Request) {
  try {
    const p = new URL(request.url).searchParams;
    const query: AdminKycListQuery = {
      cursor: p.get("Cursor") || undefined,
      limit: p.has("Limit") ? Number(p.get("Limit")) : undefined,
      providerKey: p.get("ProviderKey") || undefined,
      search: p.get("Search") || undefined,
      startedFromUtc: p.get("StartedFromUtc") || undefined,
      startedToUtc: p.get("StartedToUtc") || undefined,
      status: p.get("Status") || undefined,
    };
    return Response.json(
      await (await createAppServerApiClient()).adminKyc.list(query),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

import type { ListAdminUsersQuery } from "@template/api-client/admin-users";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

export async function GET(request: Request) {
  try {
    const search = new URL(request.url).searchParams;
    const query: ListAdminUsersQuery = {
      search: search.get("Search") || undefined,
      role: search.get("Role") || undefined,
      isLocked: search.has("IsLocked")
        ? search.get("IsLocked") === "true"
        : undefined,
      tenantId: search.get("TenantId") || undefined,
      page: search.has("Page") ? Number(search.get("Page")) : undefined,
      pageSize: search.has("PageSize")
        ? Number(search.get("PageSize"))
        : undefined,
    };
    return Response.json(
      await (await createAppServerApiClient()).adminUsers.list(query),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

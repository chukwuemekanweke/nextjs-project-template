import { getCurrentPermissions } from "@template/api-client/authentication";
import { apiRouteError } from "@/lib/api-route-error";
import { noStoreJson } from "@/lib/no-store-json";
import { createAppServerApiClient } from "@/lib/server-api";

/*
 * The signed-in administrator's own effective permissions (backend
 * BE-AUTH-02), resolved from current role membership on every call. The
 * portal uses them only to hide navigation; every protected endpoint still
 * authorizes itself. The backend's status codes and problem bodies pass
 * through unchanged, so a 401 still drives session refresh and a failure is
 * never turned into an empty grant. Per-caller data: never cached.
 */
export async function GET() {
  try {
    return noStoreJson(
      await getCurrentPermissions(await createAppServerApiClient()),
    );
  } catch (error) {
    const response = apiRouteError(error);
    response.headers.set("Cache-Control", "no-store, private");
    return response;
  }
}

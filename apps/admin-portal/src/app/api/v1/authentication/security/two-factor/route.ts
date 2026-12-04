import { getTwoFactorStatus } from "@template/api-client/authentication";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { noStoreJson } from "@/lib/no-store-json";

/*
 * Admin authenticator enrollment (CAF-FE-019). The admitted administrator
 * enrolls for their own account through these narrow BFF routes, which
 * mirror the backend paths; step-up MFA needs an enrolled authenticator.
 * Disable and recovery-code regeneration are intentionally not offered.
 */
export async function GET() {
  try {
    return noStoreJson(
      await getTwoFactorStatus(await createAppServerApiClient()),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

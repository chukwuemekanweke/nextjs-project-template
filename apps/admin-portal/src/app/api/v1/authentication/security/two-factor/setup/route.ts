import { setupTwoFactor } from "@template/api-client/authentication";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { noStoreJson } from "@/lib/no-store-json";

/** Starts authenticator setup; the shared key is shown once, never stored. */
export async function POST() {
  try {
    return noStoreJson(await setupTwoFactor(await createAppServerApiClient()));
  } catch (error) {
    return apiRouteError(error);
  }
}

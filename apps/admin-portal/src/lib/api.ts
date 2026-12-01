import { TENANT_ID_HEADER } from "@template/api-client";
import { createBrowserApiClient } from "@template/api-client/browser";
import { env } from "@/config/env";
import { sessionFetch } from "./session-fetch";

/** Browser-safe client for approved public or same-origin API calls. */
export const browserApi = createBrowserApiClient({
  baseUrl:
    typeof window === "undefined" ? env.apiBaseUrl : window.location.origin,
  defaultHeaders: { [TENANT_ID_HEADER]: env.tenantId },
  fetch: sessionFetch,
});
export { sessionFetch as authenticatedFetch } from "./session-fetch";

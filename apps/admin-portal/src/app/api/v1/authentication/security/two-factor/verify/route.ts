import { verifyTwoFactorEnrollment } from "@template/api-client/authentication";
import { invalidRequestResponse, readJsonObject } from "@/lib/admin-step-up";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { noStoreJson } from "@/lib/no-store-json";

/**
 * Confirms enrollment with a six-digit authenticator code. Only `code` is
 * forwarded; the one-time recovery codes go back to this browser once.
 */
export async function POST(request: Request) {
  try {
    const body = await readJsonObject(request);
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    if (!/^\d{6}$/.test(code)) {
      return invalidRequestResponse("Enter the six-digit code.");
    }
    return noStoreJson(
      await verifyTwoFactorEnrollment(await createAppServerApiClient(), {
        code,
      }),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

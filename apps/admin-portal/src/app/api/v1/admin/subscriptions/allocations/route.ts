import { adminSubscriptionStepUpOperations as stepUp } from "@template/api-client/admin-subscriptions";
import {
  invalidRequestResponse,
  invalidStepUpResponse,
  readAdminStepUpCode,
  readJsonObject,
  withAdminStepUp,
} from "@/lib/admin-step-up";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { parseAllocationBody } from "../subscription-request";

/*
 * Complimentary subscription allocation (subscriptions.allocate, CAF-FE-016).
 * The body is validated and allowlisted, a fresh authenticator code is
 * exchanged for a single-use proof bound to that exact body, and the same
 * object is sent once. The backend's success status is preserved: `201` for
 * a new allocation, `200` for an idempotent replay of the same key.
 */

const PATH = "/api/v1/admin/subscriptions/allocations";

export async function POST(request: Request) {
  const code = readAdminStepUpCode(request);
  if (!code) return invalidStepUpResponse();
  const json = await readJsonObject(request);
  const parsed = json ? parseAllocationBody(json) : null;
  if (!parsed?.ok) return invalidRequestResponse(parsed?.title);
  const body = parsed.value;
  try {
    const client = await createAppServerApiClient();
    let status = 201;
    const result = await withAdminStepUp({
      code,
      intendedRequest: { body, method: "POST", path: PATH, query: null },
      operation: stepUp.allocate,
      perform: (headers) =>
        client.adminSubscriptions.allocate(body, {
          headers,
          onResponse: (response) => {
            status = response.status;
          },
        }),
    });
    return Response.json(result, { status: status === 200 ? 200 : 201 });
  } catch (error) {
    return apiRouteError(error);
  }
}

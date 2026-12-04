import { adminSubscriptionPlanStepUpOperations as stepUp } from "@template/api-client/admin-subscription-plans";
import {
  invalidRequestResponse,
  invalidStepUpResponse,
  readAdminStepUpCode,
  readJsonObject,
  withAdminStepUp,
} from "@/lib/admin-step-up";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { parseCreatePlanRequest } from "./plan-request";

/*
 * Same-origin BFF for admin subscription plans. Reads forward only the
 * `IsActive` filter. Creation needs a fresh authenticator code, exchanged
 * here for a single-use proof bound to the exact body that is sent; the
 * backend authorizes `subscriptions.read` / `subscriptions.plans.manage`.
 */

const PATH = "/api/v1/admin/subscription-plans";

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("IsActive");
  if (raw !== null && raw !== "true" && raw !== "false") {
    return invalidRequestResponse("IsActive must be true or false.");
  }
  try {
    const client = await createAppServerApiClient();
    const plans = await client.adminSubscriptionPlans.list(
      raw === null ? {} : { isActive: raw === "true" },
    );
    return Response.json(plans);
  } catch (error) {
    return apiRouteError(error);
  }
}

export async function POST(request: Request) {
  const code = readAdminStepUpCode(request);
  if (!code) return invalidStepUpResponse();
  const body = await readJsonObject(request);
  const parsed = body ? parseCreatePlanRequest(body) : null;
  if (!parsed?.ok) return invalidRequestResponse(parsed?.title);
  try {
    const client = await createAppServerApiClient();
    const plan = await withAdminStepUp({
      code,
      intendedRequest: {
        body: parsed.value,
        method: "POST",
        path: PATH,
        query: null,
      },
      operation: stepUp.create,
      perform: (headers) =>
        client.adminSubscriptionPlans.create(parsed.value, { headers }),
    });
    return Response.json(plan, { status: 201 });
  } catch (error) {
    return apiRouteError(error);
  }
}

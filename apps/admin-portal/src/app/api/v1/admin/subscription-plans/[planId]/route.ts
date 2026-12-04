import { adminSubscriptionPlanStepUpOperations as stepUp } from "@template/api-client/admin-subscription-plans";
import {
  invalidRequestResponse,
  invalidStepUpResponse,
  isGuid,
  readAdminStepUpCode,
  readJsonObject,
  withAdminStepUp,
} from "@/lib/admin-step-up";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { parseUpdatePlanRequest } from "../plan-request";

/** Updates a plan's name, prices and card copy (step-up required). */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ planId: string }> },
) {
  const { planId } = await params;
  if (!isGuid(planId)) return new Response(null, { status: 404 });
  const code = readAdminStepUpCode(request);
  if (!code) return invalidStepUpResponse();
  const body = await readJsonObject(request);
  const parsed = body ? parseUpdatePlanRequest(body) : null;
  if (!parsed?.ok) return invalidRequestResponse(parsed?.title);
  try {
    const client = await createAppServerApiClient();
    const plan = await withAdminStepUp({
      code,
      intendedRequest: {
        body: parsed.value,
        method: "PUT",
        path: `/api/v1/admin/subscription-plans/${planId}`,
        query: null,
      },
      operation: stepUp.update,
      perform: (headers) =>
        client.adminSubscriptionPlans.update({ planId }, parsed.value, {
          headers,
        }),
    });
    return Response.json(plan);
  } catch (error) {
    return apiRouteError(error);
  }
}

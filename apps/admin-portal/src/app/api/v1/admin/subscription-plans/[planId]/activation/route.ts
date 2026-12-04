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
import { parsePlanActivationRequest } from "../../plan-request";

/** Activates or deactivates a plan (step-up required; plans are never deleted). */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ planId: string }> },
) {
  const { planId } = await params;
  if (!isGuid(planId)) return new Response(null, { status: 404 });
  const code = readAdminStepUpCode(request);
  if (!code) return invalidStepUpResponse();
  const body = await readJsonObject(request);
  const parsed = body ? parsePlanActivationRequest(body) : null;
  if (!parsed?.ok) return invalidRequestResponse(parsed?.title);
  try {
    const client = await createAppServerApiClient();
    const plan = await withAdminStepUp({
      code,
      intendedRequest: {
        body: parsed.value,
        method: "PUT",
        path: `/api/v1/admin/subscription-plans/${planId}/activation`,
        query: null,
      },
      operation: stepUp.setActivation,
      perform: (headers) =>
        client.adminSubscriptionPlans.setActivation({ planId }, parsed.value, {
          headers,
        }),
    });
    return Response.json(plan);
  } catch (error) {
    return apiRouteError(error);
  }
}

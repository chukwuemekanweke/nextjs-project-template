import {
  adminPaymentProviderReasonMaxLength,
  adminPaymentProviderStepUpOperations,
  type SetAdminPaymentProviderActivationRequest,
} from "@template/api-client/admin-payments";
import {
  invalidRequestResponse,
  invalidStepUpResponse,
  isGuid,
  readAdminStepUpCode,
  readJsonObject,
  withAdminStepUp,
} from "@/lib/admin-step-up";
import { apiRouteError, notFoundProblem } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

function parseRequest(
  body: Record<string, unknown>,
): SetAdminPaymentProviderActivationRequest | null {
  if (typeof body.isActive !== "boolean") return null;
  if (body.reason !== undefined && typeof body.reason !== "string") return null;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length > adminPaymentProviderReasonMaxLength) return null;
  return { isActive: body.isActive, ...(reason ? { reason } : {}) };
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ providerId: string }> },
) {
  const { providerId } = await params;
  if (!isGuid(providerId)) return notFoundProblem();
  const code = readAdminStepUpCode(request);
  if (!code) return invalidStepUpResponse();
  const body = await readJsonObject(request);
  const parsed = body ? parseRequest(body) : null;
  if (!parsed) return invalidRequestResponse("Invalid provider activation.");

  try {
    const client = await createAppServerApiClient();
    await withAdminStepUp({
      code,
      intendedRequest: {
        body: parsed,
        method: "PUT",
        path: `/api/v1/payment-providers/${providerId}/activation`,
        query: null,
      },
      operation: adminPaymentProviderStepUpOperations.setActivation,
      perform: (headers) =>
        client.adminPayments.setProviderActivation({ providerId }, parsed, {
          headers,
        }),
    });
    return new Response(null, { status: 204 });
  } catch (error) {
    return apiRouteError(error);
  }
}

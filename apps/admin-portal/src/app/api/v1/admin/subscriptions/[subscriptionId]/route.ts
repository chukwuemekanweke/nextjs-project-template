import { apiRouteError } from "@/lib/api-route-error";
import { invalidRequestResponse, isGuid } from "@/lib/admin-step-up";
import { createAppServerApiClient } from "@/lib/server-api";
import { parseHistoryLimit } from "../subscription-request";

/** One subscription with its bounded history (subscriptions.read). */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ subscriptionId: string }> },
) {
  const { subscriptionId } = await params;
  if (!isGuid(subscriptionId)) return new Response(null, { status: 404 });
  const historyLimit = parseHistoryLimit(request.url);
  if (!historyLimit.ok) return invalidRequestResponse(historyLimit.title);
  try {
    const client = await createAppServerApiClient();
    return Response.json(
      await client.adminSubscriptions.detail(
        { subscriptionId },
        { historyLimit: historyLimit.value },
      ),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

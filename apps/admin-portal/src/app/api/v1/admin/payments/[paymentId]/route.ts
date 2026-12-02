import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ paymentId: string }> },
) {
  try {
    const { paymentId } = await params;
    const raw = new URL(request.url).searchParams.get("WebhookHistoryLimit");
    const webhookHistoryLimit = raw === null ? undefined : Number(raw);
    return Response.json(
      await (
        await createAppServerApiClient()
      ).adminPayments.detail({ paymentId }, { webhookHistoryLimit }),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

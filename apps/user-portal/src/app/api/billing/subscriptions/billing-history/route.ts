import { getBillingHistory } from "@template/api-client/subscriptions";
import { apiRouteError } from "@/lib/api-route-error";
import {
  billingValidationError,
  ownerTypeFromQuery,
  positiveIntegerFromQuery,
} from "@/lib/billing-bff";
import { createAppServerApiClient } from "@/lib/server-api";

export async function GET(request: Request) {
  const ownerType = ownerTypeFromQuery(request);
  if (!ownerType) {
    return billingValidationError(
      "BillingAccountOwnerType",
      "BillingAccountOwnerType must be Tenant or Stakeholder.",
    );
  }
  try {
    return Response.json(
      await getBillingHistory(await createAppServerApiClient(), {
        BillingAccountOwnerType: ownerType,
        Cursor: new URL(request.url).searchParams.get("Cursor") || undefined,
        Limit: positiveIntegerFromQuery(request, "Limit"),
      }),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

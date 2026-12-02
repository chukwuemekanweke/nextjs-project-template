import type { AdminPaymentsListRequest } from "@template/api-client/admin-payments";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

const number = (value: string | null) =>
  value === null ? undefined : Number(value);

export function adminPaymentsQuery(url: string): AdminPaymentsListRequest {
  const p = new URL(url).searchParams;
  return {
    tenantId: p.get("TenantId") || undefined,
    stakeholderId: p.get("StakeholderId") || undefined,
    paymentProviderId: p.get("PaymentProviderId") || undefined,
    currencyId: p.get("CurrencyId") || undefined,
    paymentIntent:
      (p.get("PaymentIntent") as AdminPaymentsListRequest["paymentIntent"]) ||
      undefined,
    paymentStatus:
      (p.get("PaymentStatus") as AdminPaymentsListRequest["paymentStatus"]) ||
      undefined,
    paymentMethodType: p.get("PaymentMethodType") || undefined,
    createdFromUtc: p.get("CreatedFromUtc") || undefined,
    createdToUtc: p.get("CreatedToUtc") || undefined,
    search: p.get("Search") || undefined,
    cursor: p.get("Cursor") || undefined,
    limit: number(p.get("Limit")),
  };
}

export async function GET(request: Request) {
  try {
    return Response.json(
      await (
        await createAppServerApiClient()
      ).adminPayments.list(adminPaymentsQuery(request.url)),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

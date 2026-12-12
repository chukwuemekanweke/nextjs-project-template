import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
export async function GET(request: Request) {
  try {
    const p = new URL(request.url).searchParams;
    return Response.json(
      await (
        await createAppServerApiClient()
      ).adminRegistrationAnalytics.users({
        from: p.get("From") || undefined,
        cursor: p.get("Cursor") || undefined,
        limit: validLimit(p.get("Limit")) ?? 20,
        tenantId: p.get("TenantId") || undefined,
        to: p.get("To") || undefined,
      }),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

function validLimit(value: string | null): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 100
    ? parsed
    : null;
}

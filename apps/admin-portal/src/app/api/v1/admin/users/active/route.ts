import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const date = params.get("Date");
    if (!date || !isIsoDate(date)) {
      return Response.json(
        { status: 400, title: "A valid activity date is required." },
        { status: 400 },
      );
    }
    return Response.json(
      await (
        await createAppServerApiClient()
      ).adminActiveUserAnalytics.users({
        date,
        page: positiveInteger(params.get("Page")) ?? 1,
        pageSize: 20,
      }),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function positiveInteger(value: string | null): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

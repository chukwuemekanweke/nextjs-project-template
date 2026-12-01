import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const from = params.get("From");
    const to = params.get("To");
    if (
      (from !== null && !isIsoDate(from)) ||
      (to !== null && !isIsoDate(to)) ||
      (from !== null && to !== null && from > to)
    ) {
      return Response.json(
        { status: 400, title: "A valid UTC reporting range is required." },
        { status: 400 },
      );
    }
    return Response.json(
      await (
        await createAppServerApiClient()
      ).adminActiveUserAnalytics.analytics({
        from: from || undefined,
        to: to || undefined,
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

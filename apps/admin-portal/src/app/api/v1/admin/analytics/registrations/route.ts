import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

const intervals = ["Day", "Week", "Month", "Year"] as const;

export async function GET(request: Request) {
  try {
    const p = new URL(request.url).searchParams;
    const requestedInterval = p.get("Interval");
    const interval = intervals.find((value) => value === requestedInterval);
    return Response.json(
      await (
        await createAppServerApiClient()
      ).adminRegistrationAnalytics.analytics({
        from: p.get("From") || undefined,
        interval: interval ?? "Day",
        to: p.get("To") || undefined,
      }),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

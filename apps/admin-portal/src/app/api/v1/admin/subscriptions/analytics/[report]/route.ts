import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import {
  isSubscriptionAnalyticsReport,
  parseSubscriptionAnalyticsRequest,
} from "../analytics-request";

/*
 * Same-origin BFF for the five admin subscription analytics reads
 * (CAF-FE-017). Filters are validated and allowlisted in
 * `analytics-request.ts`; the access token stays in the server session. The
 * backend authorizes `subscriptions.analytics.read`, and its status codes
 * (including 401 and 403) pass through unchanged.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ report: string }> },
) {
  const { report } = await params;
  if (!isSubscriptionAnalyticsReport(report)) {
    return new Response(null, { status: 404 });
  }
  const parsed = parseSubscriptionAnalyticsRequest(request.url, report);
  if (!parsed.ok) {
    return Response.json({ status: 400, title: parsed.title }, { status: 400 });
  }
  try {
    const analytics = (await createAppServerApiClient())
      .adminSubscriptionAnalytics;
    const query = parsed.query;
    switch (report) {
      case "summary":
        return Response.json(await analytics.summary(query));
      case "timeline":
        return Response.json(
          await analytics.timeline({ ...query, interval: parsed.interval }),
        );
      case "renewals":
        return Response.json(await analytics.renewals(query));
      case "plans":
        return Response.json(await analytics.plans(query));
      case "statuses":
        return Response.json(await analytics.statuses(query));
    }
  } catch (error) {
    return apiRouteError(error);
  }
}

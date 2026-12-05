import {
  apiRouteError,
  invalidRequestProblem,
  notFoundProblem,
} from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import {
  isSubscriptionAnalyticsDrillDown,
  isSubscriptionAnalyticsReport,
  parseSubscriptionAnalyticsRenewalRecordsRequest,
  parseSubscriptionAnalyticsRequest,
  parseSubscriptionAnalyticsSubscriptionsRequest,
  type SubscriptionAnalyticsDrillDown,
} from "../analytics-request";

/*
 * Same-origin BFF for the five admin subscription analytics reads and their
 * two drill-downs (CAF-FE-017). Filters are validated and allowlisted in
 * `analytics-request.ts`; the access token stays in the server session. The
 * backend authorizes `subscriptions.analytics.read` (drill-downs also need
 * `subscriptions.read`), and its status codes (including 401 and 403) pass
 * through unchanged.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ report: string }> },
) {
  const { report } = await params;
  if (isSubscriptionAnalyticsDrillDown(report)) {
    return drillDown(request, report);
  }
  if (!isSubscriptionAnalyticsReport(report)) {
    return notFoundProblem();
  }
  const parsed = parseSubscriptionAnalyticsRequest(request.url, report);
  if (!parsed.ok) {
    return invalidRequestProblem(parsed.title);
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

async function drillDown(
  request: Request,
  kind: SubscriptionAnalyticsDrillDown,
) {
  const parsed =
    kind === "subscriptions"
      ? parseSubscriptionAnalyticsSubscriptionsRequest(request.url)
      : parseSubscriptionAnalyticsRenewalRecordsRequest(request.url);
  if (!parsed.ok) {
    return invalidRequestProblem(parsed.title);
  }
  try {
    const analytics = (await createAppServerApiClient())
      .adminSubscriptionAnalytics;
    return Response.json(
      "metric" in parsed.query
        ? await analytics.subscriptions(parsed.query)
        : await analytics.renewalRecords(parsed.query),
    );
  } catch (error) {
    return apiRouteError(error);
  }
}

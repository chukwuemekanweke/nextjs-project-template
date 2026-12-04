import {
  paymentAnalyticsIntervals,
  type PaymentAnalyticsInterval,
  type PaymentAnalyticsQuery,
  type PaymentAnalyticsReport,
} from "@template/api-client/admin-payment-analytics";
import {
  adminPaymentIntents,
  adminPaymentStatuses,
  type AdminPaymentIntent,
  type AdminPaymentStatus,
} from "@template/api-client/admin-payments";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

/*
 * Same-origin BFF for the five admin payment analytics reads. Only the
 * documented filters are forwarded, each validated: inclusive ISO `DateOnly`
 * days (never converted to timestamps), GUID ids and backend enum names.
 * Anything else in the URL is dropped. The backend authorizes
 * `payments.analytics.read`; its status codes pass through unchanged.
 */

const REPORTS = [
  "summary",
  "timeline",
  "statuses",
  "providers",
  "intents",
] as const satisfies readonly PaymentAnalyticsReport[];

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ParsedPaymentAnalyticsRequest =
  | Readonly<{
      ok: true;
      query: PaymentAnalyticsQuery;
      interval: PaymentAnalyticsInterval;
    }>
  | Readonly<{ ok: false; title: string }>;

export function parsePaymentAnalyticsRequest(
  url: string,
): ParsedPaymentAnalyticsRequest {
  const params = new URL(url).searchParams;
  const from = params.get("From") || undefined;
  const to = params.get("To") || undefined;
  if (
    (from && !isIsoDate(from)) ||
    (to && !isIsoDate(to)) ||
    (from && to && from > to)
  ) {
    return { ok: false, title: "A valid UTC reporting range is required." };
  }
  const paymentProviderId = params.get("PaymentProviderId") || undefined;
  const currencyId = params.get("CurrencyId") || undefined;
  if (
    (paymentProviderId && !GUID.test(paymentProviderId)) ||
    (currencyId && !GUID.test(currencyId))
  ) {
    return { ok: false, title: "Provider and currency must be valid ids." };
  }
  const paymentIntent = params.get("PaymentIntent") || undefined;
  const paymentStatus = params.get("PaymentStatus") || undefined;
  const interval = params.get("Interval") || "Day";
  if (
    (paymentIntent &&
      !(adminPaymentIntents as readonly string[]).includes(paymentIntent)) ||
    (paymentStatus &&
      !(adminPaymentStatuses as readonly string[]).includes(paymentStatus)) ||
    !(paymentAnalyticsIntervals as readonly string[]).includes(interval)
  ) {
    return { ok: false, title: "Unsupported analytics filter." };
  }
  return {
    interval: interval as PaymentAnalyticsInterval,
    ok: true,
    query: {
      currencyId,
      from,
      paymentIntent: paymentIntent as AdminPaymentIntent | undefined,
      paymentProviderId,
      paymentStatus: paymentStatus as AdminPaymentStatus | undefined,
      to,
    },
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ report: string }> },
) {
  const { report } = await params;
  if (!(REPORTS as readonly string[]).includes(report)) {
    return new Response(null, { status: 404 });
  }
  const parsed = parsePaymentAnalyticsRequest(request.url);
  if (!parsed.ok) {
    return Response.json({ status: 400, title: parsed.title }, { status: 400 });
  }
  try {
    const analytics = (await createAppServerApiClient()).adminPaymentAnalytics;
    const query = parsed.query;
    switch (report as PaymentAnalyticsReport) {
      case "summary":
        return Response.json(await analytics.summary(query));
      case "timeline":
        return Response.json(
          await analytics.timeline({ ...query, interval: parsed.interval }),
        );
      case "statuses":
        return Response.json(await analytics.statuses(query));
      case "providers":
        return Response.json(await analytics.providers(query));
      case "intents":
        return Response.json(await analytics.intents(query));
    }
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

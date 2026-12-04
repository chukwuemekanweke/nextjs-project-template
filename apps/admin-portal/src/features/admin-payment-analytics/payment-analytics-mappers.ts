import type {
  PaymentAnalyticsCurrency,
  PaymentAnalyticsDecimal,
  PaymentAnalyticsIntentsResponse,
  PaymentAnalyticsProvidersResponse,
  PaymentAnalyticsStatusesResponse,
  PaymentAnalyticsSummaryResponse,
  PaymentAnalyticsTimelineBucket,
  PaymentAnalyticsTimelineResponse,
} from "@template/api-client/admin-payment-analytics";
import { isApiError } from "@template/api-client";
import {
  compactMoneyMetric,
  countMetric,
  forbiddenDetailsFromError,
  moneyMetric,
  withMetricContext,
  type AdminChartData,
  type AdminDonutData,
  type AdminDonutSegment,
  type AdminMetric,
  type AdminOptionsState,
  type UtcDateRange,
} from "@/components/admin-patterns";
import type { AnalyticsScreenState } from "../admin-analytics-shared/analytics-layout";
import {
  describePaymentStatus,
  paymentIntentLabel,
} from "../admin-payments/payments-model";
import type {
  PaymentAnalyticsFilters,
  PaymentAnalyticsModel,
  PaymentBreakdownRow,
  PaymentBreakdownState,
  PaymentPeriodLink,
} from "./payment-analytics-model";
import { paymentTransactionsHref } from "./payment-analytics-url";

/*
 * Maps the five backend analytics reads into the screen model. Nothing is
 * aggregated client-side: each figure is a backend value, and monetary rows
 * are only *selected* by currency, never added across currencies.
 */

/** A settled-or-pending read, as returned by `useQuery`. */
export type AnalyticsRead<T> = Readonly<{
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  isPlaceholderData?: boolean;
}>;

export type PaymentAnalyticsReads = Readonly<{
  summary: AnalyticsRead<PaymentAnalyticsSummaryResponse>;
  /** Summary without the currency filter: the currency options source. */
  currencies: AnalyticsRead<PaymentAnalyticsSummaryResponse>;
  timeline: AnalyticsRead<PaymentAnalyticsTimelineResponse>;
  statuses: AnalyticsRead<PaymentAnalyticsStatusesResponse>;
  providers: AnalyticsRead<PaymentAnalyticsProvidersResponse>;
  intents: AnalyticsRead<PaymentAnalyticsIntentsResponse>;
}>;

export const PAYMENT_ANALYTICS_PERMISSION = "payments.analytics.read";
const SUMMARY_PATH = "/api/v1/admin/payments/analytics/summary";

type ReportedCurrency = Readonly<{ id: string; code: string }>;

/** Currency options from the unfiltered summary (backend-reported only). */
export function mapCurrencyOptions(
  read: AnalyticsRead<PaymentAnalyticsSummaryResponse>,
  selectedId: string,
): AdminOptionsState {
  if (read.isPending) return { state: "loading" };
  if (read.error || !read.data) {
    return {
      message: "Currencies could not be loaded.",
      state: "error",
    };
  }
  const options = read.data.currencies.map((currency) => ({
    label: currency.currencyCode,
    value: currency.currencyId,
  }));
  if (selectedId && !options.some((option) => option.value === selectedId)) {
    // Kept so the selection stays visible; never relabelled as another code.
    options.push({ label: "Selected currency", value: selectedId });
  }
  return { options, state: "ready" };
}

/**
 * The currency whose amounts are shown: the requested one, otherwise the
 * single reported currency, otherwise the one with the most transactions.
 */
export function selectReportedCurrency(
  currencies: readonly PaymentAnalyticsCurrency[],
  requestedId: string,
): ReportedCurrency | null {
  const requested = requestedId
    ? currencies.find((currency) => currency.currencyId === requestedId)
    : undefined;
  const chosen =
    requested ??
    (requestedId
      ? undefined
      : [...currencies].sort(
          (a, b) =>
            b.transactionCount - a.transactionCount ||
            a.currencyCode.localeCompare(b.currencyCode),
        )[0]);
  return chosen ? { code: chosen.currencyCode, id: chosen.currencyId } : null;
}

export function mapPaymentAnalyticsState(
  reads: PaymentAnalyticsReads,
  filters: PaymentAnalyticsFilters,
  range: UtcDateRange,
): AnalyticsScreenState<PaymentAnalyticsModel> {
  const { summary } = reads;
  if (summary.isPending) return { state: "loading" };
  const forbidden = forbiddenDetailsFromError(summary.error, {
    path: SUMMARY_PATH,
  });
  if (forbidden) {
    return {
      permission: PAYMENT_ANALYTICS_PERMISSION,
      requestDetails: forbidden,
      state: "forbidden",
    };
  }
  if (summary.error || !summary.data) {
    return {
      message: isApiError(summary.error)
        ? summary.error.safeMessage
        : "Payment analytics could not be loaded.",
      state: "error",
    };
  }

  const data = summary.data;
  const knownCurrencies = reads.currencies.data?.currencies ?? data.currencies;
  const reported =
    selectReportedCurrency(data.currencies, filters.currency) ??
    selectReportedCurrency(knownCurrencies, filters.currency);
  const currencyRow = reported
    ? data.currencies.find((row) => row.currencyId === reported.id)
    : undefined;
  const linkBase = {
    currencyId: reported?.id,
    intent: filters.intent || undefined,
    providerId: filters.provider || undefined,
    range,
    status: filters.status || undefined,
  };
  const timeline = mapTimeline(reads.timeline, reported, range, linkBase);

  return {
    data: {
      countTrend: timeline.counts,
      intents: mapIntents(reads.intents, reported, linkBase),
      metrics: mapMetrics(data, currencyRow, reported),
      otherCurrencyCodes: data.currencies
        .filter((row) => row.currencyId !== reported?.id)
        .map((row) => row.currencyCode),
      periods: timeline.periods,
      providers: mapProviders(reads.providers, reported, linkBase),
      refreshing: Object.values(reads).some((read) => read.isPlaceholderData),
      reportedCurrencyCode: reported?.code ?? "",
      reportingRange: range,
      statusBreakdown: mapStatuses(reads.statuses, reported, linkBase),
      transactionsHref: paymentTransactionsHref(linkBase),
      volumeTrend: timeline.volume,
    },
    state: "ready",
  };
}

/* ------------------------------------------------------------------------ */
/* KPIs                                                                      */
/* ------------------------------------------------------------------------ */

const NO_PAYMENTS: AdminMetric = {
  reason: "No payments in this period.",
  state: "unavailable",
};

function mapMetrics(
  summary: PaymentAnalyticsSummaryResponse,
  row: PaymentAnalyticsCurrency | undefined,
  reported: ReportedCurrency | null,
): PaymentAnalyticsModel["metrics"] {
  const crossCurrency = summary.currencies.length > 1;
  const money = (value: PaymentAnalyticsDecimal | undefined) =>
    row && reported && value !== undefined
      ? amountMetric(value, reported.code)
      : NO_PAYMENTS;
  const completed = summary.successfulCount + summary.unsuccessfulCount;
  return [
    {
      id: "transactions",
      label: "Transactions",
      metric: withMetricContext(
        countMetric(summary.transactionCount),
        crossCurrency ? "All currencies" : undefined,
      ),
    },
    {
      id: "volume",
      label: "Processed volume",
      metric: withMetricContext(
        money(row?.attemptedVolume),
        "All attempted payments",
      ),
    },
    {
      id: "successful-volume",
      label: "Successful volume",
      metric: money(row?.successfulVolume),
    },
    {
      id: "success-rate",
      label: "Success rate",
      metric:
        completed === 0
          ? { reason: "No completed payments yet.", state: "unavailable" }
          : withMetricContext(
              percentMetric(summary.successRate),
              crossCurrency
                ? "All currencies · excludes processing"
                : "Excludes processing",
            ),
    },
    {
      id: "failed-volume",
      label: "Failed volume",
      metric: money(row?.failedVolume),
    },
    {
      id: "processing-volume",
      label: "Processing volume",
      metric: withMetricContext(
        money(row?.processingVolume),
        summary.processingCount > 0 && !crossCurrency
          ? `${summary.processingCount.toLocaleString("en-US")} in progress`
          : undefined,
      ),
    },
    {
      id: "average",
      label: "Average successful payment",
      metric:
        row && reported
          ? averageMetric(row.averageSuccessfulTransactionValue, reported.code)
          : NO_PAYMENTS,
    },
  ];
}

/** Compact for safe integers, otherwise the exact minor-unit formatting. */
function amountMetric(
  value: PaymentAnalyticsDecimal,
  code: string,
): AdminMetric {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(amount)
    ? compactMoneyMetric(amount, code)
    : moneyMetric(String(value), code);
}

/**
 * The backend average can hold fractional minor units (two decimals); it is
 * rounded half-up to a whole minor unit for display only.
 */
function averageMetric(
  value: PaymentAnalyticsDecimal,
  code: string,
): AdminMetric {
  const rounded = roundMinorUnits(value);
  if (rounded === null) {
    return { reason: "Not reported.", state: "unavailable" };
  }
  const metric = amountMetric(rounded, code);
  return withMetricContext(
    metric,
    rounded === String(value) ? undefined : "Rounded",
  );
}

export function roundMinorUnits(value: PaymentAnalyticsDecimal): string | null {
  const text = String(value).trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const roundUp = fraction.length > 0 && Number(fraction[0]) >= 5;
  const integer = roundUp ? (BigInt(whole!) + 1n).toString() : whole!;
  return integer === "0" ? "0" : `${sign}${integer}`;
}

function percentMetric(value: PaymentAnalyticsDecimal): AdminMetric {
  const rate = Number(value);
  return Number.isFinite(rate) && rate >= 0
    ? {
        state: "ready",
        value: `${rate.toLocaleString("en-US", { maximumFractionDigits: 2 })}%`,
      }
    : { reason: "Not reported.", state: "unavailable" };
}

/* ------------------------------------------------------------------------ */
/* Charts                                                                    */
/* ------------------------------------------------------------------------ */

type LinkBase = Parameters<typeof paymentTransactionsHref>[0];

function readFailure<T>(
  read: AnalyticsRead<T>,
  what: string,
): { state: "loading" } | { state: "error"; message: string } | null {
  if (read.isPending) return { state: "loading" };
  if (read.error || !read.data) {
    return { message: `${what} could not be loaded.`, state: "error" };
  }
  return null;
}

function mapTimeline(
  read: AnalyticsRead<PaymentAnalyticsTimelineResponse>,
  reported: ReportedCurrency | null,
  range: UtcDateRange,
  linkBase: LinkBase,
): {
  volume: AdminChartData;
  counts: AdminChartData;
  periods: readonly PaymentPeriodLink[];
} {
  const failure = readFailure(read, "Payment history");
  if (failure) return { counts: failure, periods: [], volume: failure };
  const buckets = (read.data?.buckets ?? []).filter(
    (bucket) => bucket.currencyId === reported?.id,
  );
  if (!reported || buckets.length === 0) {
    const empty = {
      message: "No payments were reported for this period.",
      state: "empty",
    } as const;
    return { counts: empty, periods: [], volume: empty };
  }
  const interval = read.data?.interval ?? "Day";
  const categories = buckets.map((bucket) => periodLabel(bucket, interval));
  const periods = buckets.map((bucket, index) => ({
    href: paymentTransactionsHref({
      ...linkBase,
      range: {
        // Week/month buckets can start before the reporting range.
        end: bucket.periodEnd < range.end ? bucket.periodEnd : range.end,
        start:
          bucket.periodStart > range.start ? bucket.periodStart : range.start,
      },
    }),
    label: categories[index]!,
  }));
  const values = (pick: (bucket: PaymentAnalyticsTimelineBucket) => unknown) =>
    buckets.map((bucket) => numberOrNull(pick(bucket)));
  return {
    counts: {
      categories,
      series: [
        {
          label: "Successful",
          series: 1,
          values: values((bucket) => bucket.successfulCount),
        },
        {
          label: "Unsuccessful",
          series: 3,
          values: values((bucket) => bucket.unsuccessfulCount),
        },
        {
          label: "Processing",
          series: 4,
          values: values((bucket) => bucket.processingCount),
        },
      ],
      state: "ready",
      summary: `Payment counts per ${interval.toLowerCase()} in ${reported.code}, ${range.start} to ${range.end} (UTC).`,
    },
    periods,
    volume: {
      categories,
      series: [
        {
          label: "Successful",
          series: 1,
          values: values((bucket) => bucket.successfulVolume),
        },
        {
          label: "Failed",
          series: 2,
          values: values((bucket) => bucket.failedVolume),
        },
      ],
      state: "ready",
      summary: `Successful and failed payment volume per ${interval.toLowerCase()} in ${reported.code}, ${range.start} to ${range.end} (UTC).`,
    },
  };
}

const STATUS_SERIES: Readonly<Record<string, AdminDonutSegment["series"]>> = {
  Cancelled: 2,
  Expired: 2,
  Failed: 3,
  Initiated: 4,
  PendingInitiation: 4,
  Succeeded: 1,
  Underpaid: 2,
};

function mapStatuses(
  read: AnalyticsRead<PaymentAnalyticsStatusesResponse>,
  reported: ReportedCurrency | null,
  linkBase: LinkBase,
): AdminDonutData {
  const failure = readFailure(read, "Payment statuses");
  if (failure) return failure;
  const rows = (read.data?.statuses ?? []).filter(
    (row) => row.currencyId === reported?.id && row.transactionCount > 0,
  );
  const segments = rows.map((row) => {
    const label =
      row.paymentStatus === "PendingInitiation"
        ? "Pending initiation"
        : describePaymentStatus(row.paymentStatus).label;
    return {
      href: paymentTransactionsHref({ ...linkBase, status: row.paymentStatus }),
      hrefLabel: `${label.toLowerCase()} payment transactions`,
      label,
      series: STATUS_SERIES[row.paymentStatus] ?? 2,
      value: row.transactionCount,
    } satisfies AdminDonutSegment;
  });
  return {
    segments,
    state: "ready",
    summary: segments.length
      ? `Payments by status in ${reported?.code}: ${segments
          .map((segment) => `${segment.label} ${segment.value}`)
          .join(", ")}.`
      : "No payments by status for this period.",
  };
}

function mapProviders(
  read: AnalyticsRead<PaymentAnalyticsProvidersResponse>,
  reported: ReportedCurrency | null,
  linkBase: LinkBase,
): PaymentBreakdownState {
  const failure = readFailure(read, "The provider breakdown");
  if (failure) return failure;
  return {
    rows: (read.data?.providers ?? [])
      .filter((row) => row.currencyId === reported?.id)
      .map((row): PaymentBreakdownRow => ({
        amountMinor: row.successfulVolume,
        count: row.transactionCount,
        currencyCode: row.currencyCode,
        href: paymentTransactionsHref({
          ...linkBase,
          providerId: row.paymentProviderId,
        }),
        id: `${row.paymentProviderId}:${row.currencyId}`,
        label: row.paymentProviderName,
        successRate: rateText(row.successRate, row),
      })),
    state: "ready",
  };
}

function mapIntents(
  read: AnalyticsRead<PaymentAnalyticsIntentsResponse>,
  reported: ReportedCurrency | null,
  linkBase: LinkBase,
): PaymentBreakdownState {
  const failure = readFailure(read, "The intent breakdown");
  if (failure) return failure;
  return {
    rows: (read.data?.intents ?? [])
      .filter((row) => row.currencyId === reported?.id)
      .map((row): PaymentBreakdownRow => ({
        amountMinor: row.successfulVolume,
        count: row.transactionCount,
        currencyCode: row.currencyCode,
        href: paymentTransactionsHref({
          ...linkBase,
          intent: row.paymentIntent,
        }),
        id: `${row.paymentIntent}:${row.currencyId}`,
        label: paymentIntentLabel(row.paymentIntent),
        successRate: rateText(row.successRate, row),
      })),
    state: "ready",
  };
}

function rateText(
  value: PaymentAnalyticsDecimal,
  counts: Readonly<{ successfulCount: number; unsuccessfulCount: number }>,
): string | null {
  if (counts.successfulCount + counts.unsuccessfulCount === 0) return null;
  const metric = percentMetric(value);
  return metric.state === "ready" ? metric.value : null;
}

function numberOrNull(value: unknown): number | null {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  timeZone: "UTC",
  year: "numeric",
});

function periodLabel(
  bucket: PaymentAnalyticsTimelineBucket,
  interval: string,
): string {
  const start = new Date(`${bucket.periodStart}T00:00:00Z`);
  if (interval === "Year") return String(start.getUTCFullYear());
  if (interval === "Month") return monthYear.format(start);
  return dayMonth.format(start);
}

import {
  compactMoneyMetric,
  countMetric,
  formatUtcRange,
  withMetricContext,
  type AdminChartData,
  type AdminDonutData,
  type AdminMetric,
  type AdminRangePreset,
  type UtcDateRange,
} from "@/components/admin-patterns";
import {
  demoBuckets,
  demoDailyValue,
  demoDays,
  demoNoise,
  demoRange,
} from "@/features/admin-demo-shared/demo-calendar";
import {
  demoPaymentProviders,
  type DemoProvider,
} from "@/features/admin-demo-shared/demo-seed";

/*
 * SAMPLE payment figures for the operations overview demo only (until
 * CAF-FE-021). `/analytics/payments` is live (CAF-FE-013) and never imports
 * this module. Every figure is derived deterministically from the filters
 * over the fixed demo window.
 */

type PaymentAnalyticsFilters = Readonly<{
  range: AdminRangePreset;
  interval: "day" | "week" | "month";
  currency: string;
  provider: string;
}>;

type PaymentBreakdownRow = Readonly<{
  id: string;
  label: string;
  count: number | null;
  /** Actual currency amount. */
  amount: number | string | null;
  currencyCode: string;
  successRate: string | null;
}>;

type PaymentAnalyticsModel = Readonly<{
  reportedCurrencyCode: string;
  reportingRange?: UtcDateRange;
  metrics: readonly Readonly<{
    id: string;
    label: string;
    metric: AdminMetric;
  }>[];
  volumeTrend: AdminChartData;
  statusBreakdown: AdminDonutData;
  providers: readonly PaymentBreakdownRow[] | null;
  intents: readonly PaymentBreakdownRow[] | null;
}>;

/** Average tickets are actual currency amounts (NGN 12,500, USD 18). */
const currencies = {
  NGN: { averageAmount: 12_500, dailyPayments: 150 },
  USD: { averageAmount: 18, dailyPayments: 14 },
} as const;

/** Sample amounts keep two decimal places, like both demo currencies. */
const toCurrencyPrecision = (amount: number) => Number(amount.toFixed(2));
type DemoCurrency = keyof typeof currencies;

const intents = [
  { id: "subscription-purchase", label: "Subscription purchase", share: 0.68 },
  { id: "wallet-top-up", label: "Wallet top-up", share: 0.32 },
] as const;

type Totals = { successful: number; failed: number; processing: number };
type DayFigures = Readonly<{ counts: Totals; amounts: Totals }>;

function demoCurrency(code: string): DemoCurrency {
  return code in currencies ? (code as DemoCurrency) : "NGN";
}

/** One provider's sample payments on one day. */
function providerDay(
  provider: DemoProvider,
  currency: DemoCurrency,
  day: string,
  isLastDay: boolean,
): DayFigures {
  const { averageAmount, dailyPayments } = currencies[currency];
  const key = `payments:${currency}:${provider.id}`;
  const attempts = demoDailyValue(
    key,
    day,
    dailyPayments * (provider.share ?? 0),
  );
  const processing = isLastDay ? Math.min(attempts, 1) : 0;
  const successful = Math.round(
    (attempts - processing) * (provider.successRate ?? 0.95),
  );
  const failed = attempts - processing - successful;
  // Average ticket varies ±10% per day.
  const average = toCurrencyPrecision(
    averageAmount * (0.9 + demoNoise(`${key}:avg`, day) * 0.2),
  );
  return {
    amounts: {
      failed: toCurrencyPrecision(failed * average),
      processing: toCurrencyPrecision(processing * average),
      successful: toCurrencyPrecision(successful * average),
    },
    counts: { failed, processing, successful },
  };
}

function add(target: Totals, source: Totals): void {
  target.successful = toCurrencyPrecision(
    target.successful + source.successful,
  );
  target.failed = toCurrencyPrecision(target.failed + source.failed);
  target.processing = toCurrencyPrecision(
    target.processing + source.processing,
  );
}

const zero = (): Totals => ({ failed: 0, processing: 0, successful: 0 });
const percent = (part: number, whole: number) =>
  whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : null;

type Aggregate = Readonly<{
  currency: DemoCurrency;
  range: ReturnType<typeof demoRange>;
  days: readonly string[];
  providers: readonly DemoProvider[];
  byDay: ReadonlyMap<string, DayFigures>;
  byProvider: ReadonlyMap<string, DayFigures>;
  counts: Totals;
  amounts: Totals;
}>;

/** Daily, per-provider and total sample figures for `filters`. */
function aggregate(filters: PaymentAnalyticsFilters): Aggregate {
  const currency = demoCurrency(filters.currency);
  const range = demoRange(filters.range);
  const days = demoDays(range);
  const lastDay = days.at(-1);
  const providers = demoPaymentProviders.filter(
    (provider) => !filters.provider || provider.id === filters.provider,
  );

  const byDay = new Map<string, { counts: Totals; amounts: Totals }>();
  const byProvider = new Map<string, { counts: Totals; amounts: Totals }>();
  const counts = zero();
  const amounts = zero();
  for (const day of days) {
    const dayTotals = { amounts: zero(), counts: zero() };
    for (const provider of providers) {
      const figures = providerDay(provider, currency, day, day === lastDay);
      add(dayTotals.counts, figures.counts);
      add(dayTotals.amounts, figures.amounts);
      const providerTotals = byProvider.get(provider.id) ?? {
        amounts: zero(),
        counts: zero(),
      };
      add(providerTotals.counts, figures.counts);
      add(providerTotals.amounts, figures.amounts);
      byProvider.set(provider.id, providerTotals);
    }
    add(counts, dayTotals.counts);
    add(amounts, dayTotals.amounts);
    byDay.set(day, dayTotals);
  }
  return {
    amounts,
    byDay,
    byProvider,
    counts,
    currency,
    days,
    providers,
    range,
  };
}

/**
 * Successful and failed payment counts per bucket (the dashboard's
 * "Payments · successful vs failed"), from the same sample payments.
 */
export function paymentDemoCountTrend(filters: PaymentAnalyticsFilters) {
  const { byDay, days } = aggregate(filters);
  const buckets = demoBuckets(days, filters.interval);
  const total = (bucketDays: readonly string[], key: keyof Totals) =>
    bucketDays.reduce(
      (sum, day) => sum + (byDay.get(day)?.counts[key] ?? 0),
      0,
    );
  return {
    categories: buckets.map((bucket) => bucket.label),
    failed: buckets.map((bucket) => total(bucket.days, "failed")),
    successful: buckets.map((bucket) => total(bucket.days, "successful")),
  };
}

/** The sample model for `filters` (deterministic). */
export function paymentAnalyticsDemoModel(
  filters: PaymentAnalyticsFilters,
): PaymentAnalyticsModel {
  const {
    amounts,
    byDay,
    byProvider,
    counts,
    currency,
    days,
    providers,
    range,
  } = aggregate(filters);

  const totalCount = counts.successful + counts.failed + counts.processing;
  const totalAmount = toCurrencyPrecision(
    amounts.successful + amounts.failed + amounts.processing,
  );
  const buckets = demoBuckets(days, filters.interval);
  const bucketAmount = (bucketDays: readonly string[], key: keyof Totals) =>
    bucketDays.reduce(
      (sum, day) =>
        toCurrencyPrecision(sum + (byDay.get(day)?.amounts[key] ?? 0)),
      0,
    );

  const providerRows: PaymentBreakdownRow[] = providers.map((provider) => {
    const totals = byProvider.get(provider.id)!;
    const providerCount =
      totals.counts.successful +
      totals.counts.failed +
      totals.counts.processing;
    return {
      amount: toCurrencyPrecision(
        totals.amounts.successful +
          totals.amounts.failed +
          totals.amounts.processing,
      ),
      count: providerCount,
      currencyCode: currency,
      id: provider.id,
      label: provider.name,
      successRate: percent(totals.counts.successful, providerCount),
    };
  });

  let assignedCount = 0;
  let assignedAmount = 0;
  const intentRows: PaymentBreakdownRow[] = intents.map((intent, index) => {
    const last = index === intents.length - 1;
    const count = last
      ? totalCount - assignedCount
      : Math.round(totalCount * intent.share);
    const amount = toCurrencyPrecision(
      last ? totalAmount - assignedAmount : totalAmount * intent.share,
    );
    assignedCount += count;
    assignedAmount = toCurrencyPrecision(assignedAmount + amount);
    return {
      amount,
      count,
      currencyCode: currency,
      id: intent.id,
      label: intent.label,
      successRate: percent(counts.successful, totalCount),
    };
  });

  const intervalWord = { day: "Daily", month: "Monthly", week: "Weekly" }[
    filters.interval
  ];

  return {
    intents: intentRows,
    metrics: [
      {
        id: "transactions",
        label: "Transactions",
        metric: countMetric(totalCount),
      },
      {
        id: "volume",
        label: "Processed volume",
        metric: compactMoneyMetric(totalAmount, currency),
      },
      {
        id: "successful-volume",
        label: "Successful volume",
        metric: compactMoneyMetric(amounts.successful, currency),
      },
      {
        id: "success-rate",
        label: "Success rate",
        metric: {
          state: "ready",
          value: percent(counts.successful, totalCount) ?? "0.0%",
        },
      },
      {
        id: "failed-volume",
        label: "Failed volume",
        metric: compactMoneyMetric(amounts.failed, currency),
      },
      {
        id: "processing-volume",
        label: "Processing volume",
        metric: withMetricContext(
          compactMoneyMetric(amounts.processing, currency),
          `${counts.processing} transaction${counts.processing === 1 ? "" : "s"}`,
        ),
      },
      {
        id: "average",
        label: "Average value",
        metric: compactMoneyMetric(
          totalCount > 0 ? toCurrencyPrecision(totalAmount / totalCount) : 0,
          currency,
        ),
      },
    ],
    providers: providerRows,
    reportedCurrencyCode: currency,
    reportingRange: range,
    statusBreakdown: {
      segments: [
        { label: "Successful", series: 1, value: counts.successful },
        { label: "Failed", series: 3, value: counts.failed },
        { label: "Processing", series: 4, value: counts.processing },
      ],
      state: "ready",
      summary: `Sample data: ${counts.successful} successful, ${counts.failed} failed and ${counts.processing} processing payments.`,
    },
    volumeTrend: {
      categories: buckets.map((bucket) => bucket.label),
      series: [
        {
          label: "Successful",
          series: 1,
          values: buckets.map((bucket) =>
            bucketAmount(bucket.days, "successful"),
          ),
        },
        {
          label: "Failed",
          series: 2,
          values: buckets.map((bucket) => bucketAmount(bucket.days, "failed")),
        },
      ],
      state: "ready",
      summary: `Sample data: ${intervalWord.toLowerCase()} successful and failed payment volume in ${currency}, ${formatUtcRange(range)}.`,
    },
  };
}

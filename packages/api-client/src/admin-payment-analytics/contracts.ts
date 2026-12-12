import type {
  AdminPaymentIntent,
  AdminPaymentStatus,
} from "../admin-payments/contracts";

/*
 * Admin payment analytics (`payments.analytics.read`), verified against
 * backend `AdminPaymentAnalyticsController`. `from`/`to` are inclusive
 * `DateOnly` UTC days ("2026-11-30"), never timestamps; omitted, they default
 * to the backend's last 30 days, and a range spans at most 366 days.
 * Every monetary figure is an actual decimal currency amount (NGN 1,500.50
 * is `1500.50`) reported per currency; volumes in different currencies are
 * never summed. Rates are percentages (0-100, two decimals). Averages may
 * carry more fraction digits than the currency shows; round only for
 * display.
 */

export const paymentAnalyticsIntervals = [
  "Day",
  "Week",
  "Month",
  "Year",
] as const;
export type PaymentAnalyticsInterval =
  (typeof paymentAnalyticsIntervals)[number];

/** A decimal on the wire (actual currency amounts, percent for rates). */
export type PaymentAnalyticsDecimal = number | string;

export type PaymentAnalyticsQuery = {
  from?: string;
  to?: string;
  paymentProviderId?: string;
  currencyId?: string;
  paymentIntent?: AdminPaymentIntent;
  paymentStatus?: AdminPaymentStatus;
  tenantId?: string;
};

export type PaymentAnalyticsTimelineQuery = PaymentAnalyticsQuery & {
  interval: PaymentAnalyticsInterval;
};

/** Volumes shared by currency, timeline, provider and intent rows. */
export type PaymentAnalyticsVolumes = {
  attemptedVolume: PaymentAnalyticsDecimal;
  successfulVolume: PaymentAnalyticsDecimal;
  failedVolume: PaymentAnalyticsDecimal;
  processingVolume: PaymentAnalyticsDecimal;
  cancelledVolume: PaymentAnalyticsDecimal;
  expiredVolume: PaymentAnalyticsDecimal;
  /** Amount actually paid on underpaid transactions. */
  underpaidVolume: PaymentAnalyticsDecimal;
};

/**
 * Successful = Succeeded; unsuccessful = Failed, Cancelled, Expired or
 * Underpaid; processing = PendingInitiation or Initiated.
 */
export type PaymentAnalyticsOutcomeCounts = {
  transactionCount: number;
  successfulCount: number;
  unsuccessfulCount: number;
  underpaidCount: number;
  processingCount: number;
};

export type PaymentAnalyticsCurrency = PaymentAnalyticsVolumes & {
  currencyId: string;
  currencyCode: string;
  transactionCount: number;
  underpaidCount: number;
  averageSuccessfulTransactionValue: PaymentAnalyticsDecimal;
};

export type PaymentAnalyticsSummaryResponse = PaymentAnalyticsOutcomeCounts & {
  /** Successful / (successful + unsuccessful), across all currencies. */
  successRate: PaymentAnalyticsDecimal;
  currencies: PaymentAnalyticsCurrency[];
};

export type PaymentAnalyticsTimelineBucket = PaymentAnalyticsVolumes &
  PaymentAnalyticsOutcomeCounts & {
    periodStart: string;
    periodEnd: string;
    currencyId: string;
    currencyCode: string;
  };

export type PaymentAnalyticsTimelineResponse = {
  interval: PaymentAnalyticsInterval | (string & {});
  buckets: PaymentAnalyticsTimelineBucket[];
};

export type PaymentAnalyticsStatus = {
  paymentStatus: AdminPaymentStatus | (string & {});
  currencyId: string;
  currencyCode: string;
  transactionCount: number;
  totalAmount: PaymentAnalyticsDecimal;
  /** Share of the currency's transactions (percent). */
  percentage: PaymentAnalyticsDecimal;
};

export type PaymentAnalyticsStatusesResponse = {
  statuses: PaymentAnalyticsStatus[];
};

type PaymentAnalyticsBreakdownFigures = PaymentAnalyticsVolumes &
  PaymentAnalyticsOutcomeCounts & {
    currencyId: string;
    currencyCode: string;
    successRate: PaymentAnalyticsDecimal;
    averageSuccessfulTransactionValue: PaymentAnalyticsDecimal;
  };

export type PaymentAnalyticsProvider = PaymentAnalyticsBreakdownFigures & {
  paymentProviderId: string;
  paymentProviderName: string;
  paymentProviderKey: string;
};

export type PaymentAnalyticsProvidersResponse = {
  providers: PaymentAnalyticsProvider[];
};

export type PaymentAnalyticsIntent = PaymentAnalyticsBreakdownFigures & {
  paymentIntent: AdminPaymentIntent | (string & {});
};

export type PaymentAnalyticsIntentsResponse = {
  intents: PaymentAnalyticsIntent[];
};

const base = "/api/v1/admin/payments/analytics";

export const adminPaymentAnalyticsOperations = {
  summary: { method: "GET", path: `${base}/summary` },
  timeline: { method: "GET", path: `${base}/timeline` },
  statuses: { method: "GET", path: `${base}/statuses` },
  providers: { method: "GET", path: `${base}/providers` },
  intents: { method: "GET", path: `${base}/intents` },
} as const;

export type PaymentAnalyticsReport =
  keyof typeof adminPaymentAnalyticsOperations;

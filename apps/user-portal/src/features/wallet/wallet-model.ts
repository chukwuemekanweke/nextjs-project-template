import type {
  GetWalletTransactionsQueryResponse,
  InitiatePaymentMutationRequest,
  WalletTransactionResponse,
} from "@template/api-client/payments";
import {
  compareMoneyAmounts,
  moneyAmountToInput,
  parseMoneyInput,
} from "@template/forms";
import {
  formatMoney,
  type BadgeTone,
  type MoneyAmount,
} from "@template/ui-core";

/*
 * Wallet view model for USR-WALLET and USR-WALLET-TOP-UP.
 *
 * The backend wallet read model is incomplete (DR-059, BE-DS-005): there are
 * no balance/pending/funded aggregates, list rows carry no status, provider
 * or reference, the list has no status/date filters, and top-ups have no
 * eligible-provider list or per-intent return URLs. Nothing in production
 * builds this model yet. A future adapter maps authoritative data into it and
 * marks everything else unavailable; it must never compute balances from
 * transaction pages or invent statuses, providers or references.
 *
 * Amounts are actual decimal currency amounts (NGN 1,500.50 is `1500.50`),
 * as every first-party backend amount is; they are never rescaled.
 */

/** An authoritative actual currency amount with its currency. */
export type WalletAmount = Readonly<{
  amount: MoneyAmount;
  currencyCode: string;
}>;

/** One summary tile figure (reference `.stat`). */
export type WalletFigure =
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "error" }>
  /** The source cannot provide this figure; never computed client-side. */
  | Readonly<{ state: "unavailable" }>
  | Readonly<{
      amount: WalletAmount;
      /** Supporting text supplied by the source, for example a count. */
      detail?: string;
      state: "ready";
    }>;

/** Reference summary tiles. */
export type WalletSummary = Readonly<{
  available: WalletFigure;
  fundedThisMonth: WalletFigure;
  pending: WalletFigure;
}>;

export type WalletTransactionStatus =
  "successful" | "pending" | "failed" | "unknown";

/**
 * Row fields drawn in the reference that `WalletTransactionResponse` does not
 * return (DR-059). PREVIEW-ONLY until the wallet read model provides them;
 * the adapter leaves them undefined and the table then omits the columns.
 */
export type WalletTransactionPreviewFields = Readonly<{
  providerName?: string;
  reference?: string;
  status?: WalletTransactionStatus;
}>;

/** One list row: the wire contract plus a client key and preview fields. */
export type WalletTransaction = Readonly<
  WalletTransactionResponse &
    WalletTransactionPreviewFields & {
      /** Client key; the wire row has no identifier. */
      id: string;
    }
>;

export type WalletTransactionList =
  | Readonly<{ state: "loading" }>
  | Readonly<{ state: "error" }>
  | Readonly<{
      /** True when the source returned a next cursor. */
      hasMore: boolean;
      state: "ready";
      transactions: readonly WalletTransaction[];
    }>;

/** Reference segmented filter ("All / Successful / Pending / Failed"). */
export type WalletStatusFilter = "all" | "successful" | "pending" | "failed";

export type WalletFilters =
  /** The list endpoint has no status/date filters (DR-059). */
  | Readonly<{ state: "unavailable" }>
  | Readonly<{ state: "ready"; status: WalletStatusFilter }>;

/** A payment provider eligible for top-ups, supplied by the source. */
export type WalletTopUpProvider = Readonly<{
  /** Short method summary, for example "card or transfer". */
  description?: string;
  id: InitiatePaymentMutationRequest["paymentProviderId"];
  name: string;
}>;

export type WalletTopUpConfig =
  /** No eligible-provider list or top-up return handling yet (DR-059). */
  | Readonly<{ state: "unavailable" }>
  | Readonly<{
      currencyCode: string;
      /**
       * The currency directory's authoritative `decimalPlaces`. Omitted,
       * `Intl`'s precision for a known ISO code is used; `null` (no
       * authoritative precision) rejects every amount rather than guessing.
       */
      decimalPlaces?: number | null;
      /** Inclusive actual-amount limits, only when the source has them. */
      maximumAmount?: MoneyAmount;
      minimumAmount?: MoneyAmount;
      /** Preset actual amounts (product configuration). */
      presets: readonly MoneyAmount[];
      providers: readonly WalletTopUpProvider[];
      state: "ready";
    }>;

/** Everything the wallet screen renders. */
export type WalletScreenModel = Readonly<{
  filters: WalletFilters;
  summary: WalletSummary;
  topUp: WalletTopUpConfig;
  transactions: WalletTransactionList;
}>;

/**
 * Presentation intents. The screen only reports what the user chose;
 * initiating a payment, redirecting, filtering and paging are the adapter's
 * job. `topUp` is the input to a future `initiatePayment` call (the adapter
 * resolves `currencyId` and `paymentIntent`).
 */
export type WalletAction =
  | Readonly<{
      /**
       * The exact actual amount as a JSON-safe number for
       * `InitiatePaymentMutationRequest.amount` (NGN 1,500.50 → 1500.5).
       */
      amount: InitiatePaymentMutationRequest["amount"];
      currencyCode: string;
      paymentProviderId: InitiatePaymentMutationRequest["paymentProviderId"];
      type: "topUp";
    }>
  | Readonly<{ status: WalletStatusFilter; type: "filterStatus" }>
  | Readonly<{ type: "chooseDateRange" }>
  | Readonly<{ type: "loadMore" }>
  | Readonly<{ section: "summary" | "transactions"; type: "reload" }>;

export type WalletActionType = WalletAction["type"];

/** Text shown when top-up has no handler or no configuration. */
export const TOP_UP_UNAVAILABLE_DESCRIPTION =
  "Wallet top-ups are not available yet.";

/** Text shown when filtering has no handler or no source support. */
export const FILTERS_UNAVAILABLE_DESCRIPTION =
  "Filtering by status or date is not available yet.";

/** Whether the top-up action can be offered. */
export function canTopUp(
  topUp: WalletTopUpConfig,
): topUp is Extract<WalletTopUpConfig, { state: "ready" }> {
  return topUp.state === "ready" && topUp.providers.length > 0;
}

/* ------------------------------------------------------------------------ */
/* Wire mapping                                                              */
/* ------------------------------------------------------------------------ */

/**
 * Maps one `getWalletTransactions` page to list rows. Only contract fields
 * are copied; preview fields stay undefined. `offset` keeps keys unique
 * across appended pages.
 */
export function walletTransactionsFromResponse(
  page: GetWalletTransactionsQueryResponse,
  offset = 0,
): Extract<WalletTransactionList, { state: "ready" }> {
  return {
    hasMore: page.nextCursor !== null && page.nextCursor !== "",
    state: "ready",
    transactions: page.transactions.map((row, index) => ({
      amount: row.amount,
      currencyCode: row.currencyCode,
      id: `wallet-transaction-${offset + index}`,
      timestamp: row.timestamp,
      transactionCategory: row.transactionCategory,
      transactionTitle: row.transactionTitle,
      transactionType: row.transactionType,
    })),
  };
}

/* ------------------------------------------------------------------------ */
/* Status and filters                                                        */
/* ------------------------------------------------------------------------ */

const statusLabels: Record<WalletTransactionStatus, string> = {
  failed: "Failed",
  pending: "Pending",
  successful: "Successful",
  unknown: "Unknown",
};

const statusTones: Record<WalletTransactionStatus, BadgeTone> = {
  failed: "danger",
  pending: "warning",
  successful: "success",
  unknown: "neutral",
};

/** Badge text and tone for a row status; the text always carries meaning. */
export function walletStatusBadge(status: WalletTransactionStatus): {
  label: string;
  tone: BadgeTone;
} {
  return { label: statusLabels[status], tone: statusTones[status] };
}

export const walletStatusFilterOptions: readonly Readonly<{
  label: string;
  value: WalletStatusFilter;
}>[] = [
  { label: "All", value: "all" },
  { label: "Successful", value: "successful" },
  { label: "Pending", value: "pending" },
  { label: "Failed", value: "failed" },
];

/** Which optional reference columns the current rows can fill. */
export function walletPreviewColumns(
  transactions: readonly WalletTransaction[],
): Readonly<{ provider: boolean; reference: boolean; status: boolean }> {
  return {
    provider: transactions.some((row) => row.providerName !== undefined),
    reference: transactions.some((row) => row.reference !== undefined),
    status: transactions.some((row) => row.status !== undefined),
  };
}

/* ------------------------------------------------------------------------ */
/* Formatting                                                                */
/* ------------------------------------------------------------------------ */

const DISPLAY_LOCALE = "en-US";

/** Display options shared by every date and amount on the screen. */
export type WalletDisplayOptions = Readonly<{
  locale?: string;
  timeZone?: string;
}>;

export function formatWalletAmount(
  amount: WalletAmount,
  { locale = DISPLAY_LOCALE }: WalletDisplayOptions = {},
): string {
  return formatMoney(amount.amount, amount.currencyCode, { locale });
}

/**
 * Formats a source timestamp, or `undefined` when it is missing or invalid.
 * Never substitutes the current time.
 */
export function formatWalletDateTime(
  value: string | undefined,
  { locale = DISPLAY_LOCALE, timeZone }: WalletDisplayOptions = {},
): string | undefined {
  if (!value) return undefined;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return undefined;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(timestamp);
}

/* ------------------------------------------------------------------------ */
/* Top-up amount entry                                                       */
/* ------------------------------------------------------------------------ */

/**
 * Input text for a preset amount: the actual amount without grouping and
 * without a zero fraction ("5000", "12.50").
 */
export function topUpPresetInputText(
  amount: MoneyAmount,
  currencyCode: string,
  decimalPlaces?: number | null,
): string {
  return (
    moneyAmountToInput(amount, currencyCode, {
      decimalPlaces,
      omitZeroFraction: true,
    }) ?? ""
  );
}

export type TopUpAmountResult =
  | Readonly<{
      /** The exact typed amount, ungrouped ("1,500.50" → "1500.50"). */
      amount: string;
      ok: true;
      /** The same amount as an exact JSON number (1500.5). */
      value: number;
    }>
  | Readonly<{ error: string; ok: false }>;

/**
 * Parses the typed actual amount ("20,000", "1,500.50") with the shared
 * `parseMoneyInput` (exact decimal strings, never rounded or rescaled), then
 * checks it against the source limits.
 */
export function parseTopUpAmount(
  text: string,
  config: Pick<
    Extract<WalletTopUpConfig, { state: "ready" }>,
    "currencyCode" | "decimalPlaces" | "maximumAmount" | "minimumAmount"
  >,
  { locale = DISPLAY_LOCALE }: WalletDisplayOptions = {},
): TopUpAmountResult {
  const parsed = parseMoneyInput(text, config.currencyCode, {
    decimalPlaces: config.decimalPlaces,
  });
  if (!parsed.ok) {
    switch (parsed.reason) {
      case "empty":
        return { error: "Enter an amount.", ok: false };
      case "precision":
        return {
          error:
            parsed.decimalPlaces === 0
              ? "Enter a whole amount."
              : `Use at most ${parsed.decimalPlaces} decimal places.`,
          ok: false,
        };
      case "unsupportedCurrency":
        return {
          error: "Top-ups are not available in this currency.",
          ok: false,
        };
      case "tooLarge":
        return { error: "Enter a smaller amount.", ok: false };
      default:
        return { error: "Enter a valid amount, for example 5,000.", ok: false };
    }
  }
  if (compareMoneyAmounts(parsed.amount, 0) === 0) {
    return { error: "Enter an amount greater than zero.", ok: false };
  }
  const limit = (value: MoneyAmount) =>
    formatMoney(value, config.currencyCode, {
      decimalPlaces: config.decimalPlaces,
      locale,
    });
  if (
    config.minimumAmount !== undefined &&
    (compareMoneyAmounts(parsed.amount, config.minimumAmount) ?? 0) < 0
  ) {
    return {
      error: `The minimum top-up is ${limit(config.minimumAmount)}.`,
      ok: false,
    };
  }
  if (
    config.maximumAmount !== undefined &&
    (compareMoneyAmounts(parsed.amount, config.maximumAmount) ?? 0) > 0
  ) {
    return {
      error: `The maximum top-up is ${limit(config.maximumAmount)}.`,
      ok: false,
    };
  }
  return { amount: parsed.amount, ok: true, value: parsed.value };
}

export type TopUpDraft = Readonly<{ amount: string; providerId: string }>;

export type TopUpDraftResult =
  | Readonly<{ action: Extract<WalletAction, { type: "topUp" }>; ok: true }>
  | Readonly<{ amountError?: string; ok: false; providerError?: string }>;

/** Validates the dialog draft into a `topUp` intent. */
export function validateTopUpDraft(
  draft: TopUpDraft,
  config: Extract<WalletTopUpConfig, { state: "ready" }>,
  options: WalletDisplayOptions = {},
): TopUpDraftResult {
  const amount = parseTopUpAmount(draft.amount, config, options);
  const provider = config.providers.find(({ id }) => id === draft.providerId);
  if (!amount.ok || !provider) {
    return {
      amountError: amount.ok ? undefined : amount.error,
      ok: false,
      providerError: provider ? undefined : "Choose how you want to pay.",
    };
  }
  return {
    action: {
      amount: amount.value,
      currencyCode: config.currencyCode,
      paymentProviderId: provider.id,
      type: "topUp",
    },
    ok: true,
  };
}

/** The preset matching the typed amount, if any (for `aria-pressed`). */
export function selectedTopUpPreset(
  text: string,
  config: Extract<WalletTopUpConfig, { state: "ready" }>,
): string | undefined {
  const parsed = parseTopUpAmount(text, {
    currencyCode: config.currencyCode,
    decimalPlaces: config.decimalPlaces,
  });
  if (!parsed.ok) return undefined;
  return config.presets
    .map(String)
    .find((preset) => compareMoneyAmounts(preset, parsed.amount) === 0);
}

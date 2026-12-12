import type { BillingDocumentProps } from "@template/dashboard-ui/documents";
import {
  formatUtcDate,
  formatUtcDateRange,
  formatUtcDateTime,
  humanizeStatus,
} from "../admin-billing-shared/billing-model";
import {
  breakdownTotals,
  documentLineItems,
  moneyFormatter,
  partyBlock,
  paymentMethodLabel,
  type CurrencyPrecision,
  type DocumentBreakdown,
  type DocumentParty,
  type DocumentPayment,
  type DocumentReference,
  type DocumentSubscription,
  type Money,
} from "./financial-document-parts";

/*
 * Admin receipt presentation (CAF-FE-029). A receipt is an independent
 * financial record retrieved by its own id: its number, amount received,
 * parties and breakdown come from the receipt read, never from an invoice.
 * A wallet top-up receipt has no invoice, and a subscription receipt may
 * not reference its invoice yet (issuance is asynchronous). Receipts have
 * no persisted status; the sheet's "Paid" marking states that the receipt
 * documents a verified payment.
 */

export type AdminReceiptDetail = Readonly<{
  id: string;
  receiptNumber: string;
  description: string;
  source: string;
  billingAccountDisplayName: string;
  currencyCode: string;
  decimalPlaces?: CurrencyPrecision;
  amountReceived: Money;
  issuedAtUtc: string;
  paidAtUtc: string;
  documentVersion: number;
  issuer: DocumentParty;
  recipient: DocumentParty;
  payment: DocumentPayment;
  /** `null` for a wallet top-up, or while invoice issuance is pending. */
  invoice: DocumentReference | null;
  invoiceBreakdown: DocumentBreakdown | null;
  subscription: DocumentSubscription | null;
  walletTransactionId: string | null;
}>;

export const receiptSourceLabels: Readonly<Record<string, string>> = {
  SubscriptionPurchase: "Subscription purchase",
  SubscriptionRenewal: "Subscription renewal",
  WalletTopUp: "Wallet top-up",
};

export const receiptSourceLabel = (source: string) =>
  receiptSourceLabels[source] ?? humanizeStatus(source);

/** Verified-payment marking; not a persisted receipt status. */
export const RECEIPT_PAYMENT_STATUS = {
  label: "Paid",
  tone: "success",
} as const;

/** Receipt sheet (reference `PrintReceipt`) from the receipt's own data. */
export function receiptDocumentContent(
  receipt: AdminReceiptDetail,
): Omit<BillingDocumentProps, "brandName"> {
  const money = moneyFormatter(receipt.currencyCode, receipt.decimalPlaces);
  const paidOn = formatUtcDateTime(receipt.paidAtUtc);
  const issued = formatUtcDate(receipt.issuedAtUtc);
  const period = formatUtcDateRange(
    receipt.subscription?.periodStartUtc,
    receipt.subscription?.periodEndUtc,
  );
  const method = paymentMethodLabel(receipt.payment);
  const breakdown = receipt.invoiceBreakdown;
  return {
    facts: [
      ...(issued ? [{ label: "Issue date", value: issued }] : []),
      { label: "Source", value: receiptSourceLabel(receipt.source) },
      ...(method ? [{ label: "Payment method", value: method }] : []),
      {
        label: "Payment reference",
        mono: true,
        value: receipt.payment.merchantReference,
      },
      ...(receipt.payment.providerReference
        ? [
            {
              label: "Provider reference",
              mono: true,
              value: receipt.payment.providerReference,
            },
          ]
        : []),
      ...(receipt.invoice
        ? [{ label: "Invoice", mono: true, value: receipt.invoice.number }]
        : []),
      ...(period ? [{ label: "Billing period", value: period }] : []),
      { label: "Currency", value: receipt.currencyCode },
    ],
    footerNotes: breakdown ? [receipt.description] : [],
    highlight: {
      detail: paidOn ? `Paid on ${paidOn}` : undefined,
      label: "Amount received",
      value: money(receipt.amountReceived),
    },
    issuerName: receipt.issuer.name,
    // Without a persisted invoice breakdown the receipt shows only what it
    // records: its description and the amount received.
    lineItems: breakdown
      ? documentLineItems(breakdown.lines, money)
      : [
          {
            amount: money(receipt.amountReceived),
            description: receipt.description,
            id: "receipt",
          },
        ],
    lineItemsCaption: `Receipt ${receipt.receiptNumber} line items`,
    number: receipt.receiptNumber,
    numberLabel: "Receipt no.",
    parties: [
      partyBlock("Received from", receipt.recipient),
      partyBlock("Issued by", receipt.issuer),
    ],
    status: RECEIPT_PAYMENT_STATUS,
    title: "Receipt",
    totals: [
      ...(breakdown ? breakdownTotals(breakdown, money, "Invoice total") : []),
      {
        emphasis: breakdown ? "balance" : "total",
        label: "Amount received",
        value: money(receipt.amountReceived),
      },
    ],
  };
}

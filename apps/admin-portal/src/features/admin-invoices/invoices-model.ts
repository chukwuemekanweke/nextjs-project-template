import type { AdminMetric } from "@/components/admin-patterns";
import type { BillingDocumentProps } from "@template/dashboard-ui/documents";
import {
  formatUtcDate,
  formatUtcDateRange,
  formatUtcDateTime,
  humanizeStatus,
  type StatusPresentation,
} from "../admin-billing-shared/billing-model";
import type { BillingTimelineEvent } from "../admin-billing-shared/billing-sections";
import {
  breakdownTotals,
  documentLineItems,
  moneyFormatter,
  partyBlock,
  paymentMethodLabel,
  type CurrencyPrecision,
  type DocumentLine,
  type DocumentParty,
  type DocumentPayment,
  type DocumentReference,
  type DocumentSubscription,
  type DocumentTax,
  type Money,
} from "./financial-document-parts";

/*
 * Admin invoice presentation (ADM-INVOICES, ADM-INVOICE-DETAIL; Trello
 * FE-UI-018, live in CAF-FE-029). Mapped from the administrative invoice
 * reads (`@template/api-client/admin-financial-documents`) in
 * `admin-invoices-mappers.ts`.
 *
 * Statuses, totals, taxes and dates are shown exactly as persisted, never
 * computed: amounts are actual decimal currency amounts (never minor
 * units). Drafts have no number, issue date or party snapshots; a missing
 * value is `null` and renders "Not available" or is omitted, never invented.
 * Payment eligibility (`collection`) is independent of status and of the
 * verified settlement.
 */

export type AdminInvoiceRow = Readonly<{
  /** Invoice identifier; detail navigation uses this id only. */
  id: string;
  /** `null` for a draft. */
  invoiceNumber: string | null;
  customerName: string | null;
  customerEmail: string | null;
  /**
   * The user to link the customer to. The invoice reads return no user id
   * (billing account and tenant ids are not user ids), so live rows keep
   * this `null` and the customer is shown unlinked.
   */
  customerId: string | null;
  /** Plan and interval from the subscription reference, for example "Standard · monthly". */
  planLabel: string | null;
  total: Money;
  currencyCode: string;
  /** Currency directory precision, when known. */
  decimalPlaces?: CurrencyPrecision;
  /** Persisted lifecycle status (`Draft`, `Issued`, `Paid`, `Void`). */
  status: string;
  /**
   * The backend's read-time status the badge shows; `Overdue` exists only
   * here (derived from an issued invoice's due date by the backend).
   */
  displayStatus: string;
  isOverdue: boolean;
  sourceType: string | null;
  issuedAtUtc: string | null;
  dueAtUtc: string | null;
  receiptId: string | null;
  receiptNumber: string | null;
  subscriptionId: string | null;
}>;

/** Server-decided payment eligibility and automatic collection state. */
export type InvoiceCollection = Readonly<{
  isPayable: boolean;
  availability: string;
  automaticCollection: Readonly<{
    renewalStatus: string;
    nextAttemptAtUtc: string | null;
    collectionDeadlineUtc: string | null;
  }> | null;
}>;

export type AdminInvoiceDetail = AdminInvoiceRow &
  Readonly<{
    description: string | null;
    billingAccountDisplayName: string | null;
    /** `null` for a draft without finalized snapshots. */
    issuer: DocumentParty | null;
    recipient: DocumentParty | null;
    lines: readonly DocumentLine[];
    taxBreakdown: readonly DocumentTax[];
    subtotal: Money;
    totalDiscount: Money;
    taxAmount: Money;
    amountPaid: Money;
    amountDue: Money;
    createdAtUtc: string | null;
    paidAtUtc: string | null;
    voidedAtUtc: string | null;
    lastStatusTransitionAtUtc: string | null;
    voidReason: string | null;
    voidedBy: string | null;
    documentVersion: number | null;
    collection: InvoiceCollection | null;
    /** The payment that originated the invoice, when recorded. */
    sourcePaymentTransactionId: string | null;
    /** The verified payment that settled the invoice. */
    settlement: DocumentPayment | null;
    receipt: DocumentReference | null;
    subscription: DocumentSubscription | null;
  }>;

/** Reference KPI tiles. */
export type AdminInvoiceSummary = Readonly<{
  collected: AdminMetric;
  invoiced: AdminMetric;
  outstanding: AdminMetric;
  overdue: AdminMetric;
}>;

/** Printed on a draft so it can never pass for an issued invoice. */
export const DRAFT_DOCUMENT_WATERMARK = "DRAFT — NOT AN ISSUED INVOICE";

export const isDraftInvoice = (
  invoice: Pick<AdminInvoiceRow, "status" | "displayStatus">,
) => invoice.displayStatus === "Draft" || invoice.status === "Draft";

/** Header and accessible name; never a number invented for a draft. */
export const invoiceTitle = (
  invoice: Pick<AdminInvoiceRow, "invoiceNumber" | "status" | "displayStatus">,
) =>
  invoice.invoiceNumber ??
  (isDraftInvoice(invoice) ? "Draft invoice" : "Invoice number not available");

/**
 * Display status badge in the backend's own terms (`Issued` is a lifecycle
 * state, not a payment obligation, so it is never relabelled "Due"). The
 * caller passes the backend `displayStatus`; overdue is never computed
 * here. Unknown future values are shown in words with a neutral tone.
 */
export function describeInvoiceStatus(status: string): StatusPresentation {
  switch (status) {
    case "Paid":
      return { label: "Paid", tone: "success" };
    case "Issued":
      return { label: "Issued", tone: "warning" };
    case "Overdue":
      return { label: "Overdue", tone: "danger" };
    case "Void":
      return { label: "Void", tone: "neutral" };
    case "Draft":
      return { label: "Draft", tone: "info" };
    default:
      return { label: humanizeStatus(status), tone: "neutral" };
  }
}

export const invoiceSourceLabels: Readonly<Record<string, string>> = {
  ExternalBusinessOperation: "External business operation",
  SubscriptionPurchase: "Subscription purchase",
  SubscriptionRenewal: "Subscription renewal",
};

export const invoiceSourceLabel = (source: string | null) =>
  source ? (invoiceSourceLabels[source] ?? humanizeStatus(source)) : null;

/**
 * Payment availability says how the invoice can be collected, never that
 * it was: only `Paid` (with the verified settlement) means settled, and
 * no label infers a successful collection from a mechanism or an attempt.
 */
const availabilityText: Readonly<Record<string, StatusPresentation>> = {
  AutomaticCollection: {
    label: "Automatic collection via saved payment method",
    tone: "info",
  },
  CollectionEnded: { label: "Collection ended unpaid", tone: "danger" },
  NotIssued: { label: "Not issued (draft)", tone: "neutral" },
  NotSupported: {
    label: "No supported payment path for this invoice",
    tone: "neutral",
  },
  Paid: { label: "Settled by verified payment", tone: "success" },
  PaymentInProgress: {
    label: "Collection attempt in progress or being reconciled",
    tone: "info",
  },
  PaymentMethodRequired: {
    label: "Collection paused: no usable saved payment method",
    tone: "warning",
  },
  SettlementPending: {
    label: "Settlement pending",
    tone: "info",
  },
  Void: { label: "Void: not payable", tone: "neutral" },
};

/** Collection messaging; an unknown availability is shown neutrally. */
export function describeCollection(
  collection: InvoiceCollection,
): StatusPresentation & Readonly<{ details: readonly string[] }> {
  const known = Object.hasOwn(availabilityText, collection.availability)
    ? availabilityText[collection.availability]!
    : {
        label: `Collection status: ${humanizeStatus(collection.availability)}`,
        tone: "neutral" as const,
      };
  const auto = collection.automaticCollection;
  const next = formatUtcDateTime(auto?.nextAttemptAtUtc);
  const deadline = formatUtcDateTime(auto?.collectionDeadlineUtc);
  return {
    ...known,
    details: [
      ...(auto
        ? [`Renewal ${humanizeStatus(auto.renewalStatus).toLowerCase()}`]
        : []),
      ...(next ? [`Next attempt ${next}`] : []),
      ...(deadline ? [`Collection deadline ${deadline}`] : []),
    ],
  };
}

function notice(invoice: AdminInvoiceDetail): BillingDocumentProps["notice"] {
  const due = formatUtcDate(invoice.dueAtUtc);
  switch (invoice.displayStatus) {
    case "Draft":
      return {
        content:
          "Draft: not issued. It has no invoice number and is not a valid invoice.",
        tone: "info",
      };
    case "Paid": {
      const settlement = invoice.settlement;
      const paidOn = formatUtcDate(
        invoice.paidAtUtc ?? settlement?.completedAtUtc,
      );
      const line = [
        paidOn ? `Paid on ${paidOn}` : "Paid",
        settlement ? paymentMethodLabel(settlement) : null,
        settlement ? `Ref ${settlement.merchantReference}` : null,
        invoice.receipt ? `Receipt ${invoice.receipt.number}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      return { content: line, tone: "success" };
    }
    case "Issued":
      return {
        content: due ? `Payment due by ${due}.` : "Payment due.",
        tone: "warning",
      };
    case "Overdue":
      return {
        content: due ? `Payment overdue since ${due}.` : "Payment overdue.",
        tone: "danger",
      };
    case "Void": {
      const voided = formatUtcDate(invoice.voidedAtUtc);
      return {
        content: [
          voided ? `Voided on ${voided}.` : "Voided.",
          invoice.voidReason ? `Reason: ${invoice.voidReason}` : null,
        ]
          .filter(Boolean)
          .join(" "),
        tone: "neutral",
      };
    }
    default:
      return undefined;
  }
}

/** Document sheet content; omits anything that was not supplied. */
export function invoiceDocumentContent(
  invoice: AdminInvoiceDetail,
): Omit<BillingDocumentProps, "brandName"> {
  const money = moneyFormatter(invoice.currencyCode, invoice.decimalPlaces);
  const issued = formatUtcDate(invoice.issuedAtUtc);
  const due = formatUtcDate(invoice.dueAtUtc);
  const period = formatUtcDateRange(
    invoice.subscription?.periodStartUtc,
    invoice.subscription?.periodEndUtc,
  );
  const draft = isDraftInvoice(invoice);
  return {
    facts: [
      ...(issued ? [{ label: "Issue date", value: issued }] : []),
      ...(due ? [{ label: "Due date", value: due }] : []),
      ...(period ? [{ label: "Billing period", value: period }] : []),
      { label: "Currency", value: invoice.currencyCode },
    ],
    footerNotes: invoice.description ? [invoice.description] : [],
    issuerName: invoice.issuer?.name,
    lineItems: documentLineItems(invoice.lines, money),
    lineItemsCaption: `${invoiceTitle(invoice)} line items`,
    notice: notice(invoice),
    number:
      invoice.invoiceNumber ??
      (draft ? "Not assigned (draft)" : "Not available"),
    numberLabel: "Invoice no.",
    parties: [
      ...(invoice.recipient
        ? [partyBlock("Billed to", invoice.recipient)]
        : []),
      ...(invoice.issuer ? [partyBlock("From", invoice.issuer)] : []),
    ],
    status: describeInvoiceStatus(invoice.displayStatus),
    title: draft ? "Draft invoice" : "Invoice",
    totals: [
      ...breakdownTotals(invoice, money),
      { label: "Amount paid", value: money(invoice.amountPaid) },
      {
        emphasis: "balance" as const,
        label: "Amount due",
        value: money(invoice.amountDue),
      },
    ],
  };
}

/**
 * Document milestones from the timestamps the invoice records. This is not
 * a complete history: no actor or source is invented, and the last status
 * transition is shown as-is without inferring earlier ones.
 */
export function invoiceMilestones(
  invoice: AdminInvoiceDetail,
): BillingTimelineEvent[] {
  const events: (BillingTimelineEvent | null)[] = [
    invoice.voidedAtUtc
      ? {
          atUtc: invoice.voidedAtUtc,
          id: "voided",
          label: invoice.voidReason
            ? `Voided: ${invoice.voidReason}`
            : "Voided",
          source: invoice.voidedBy ?? undefined,
        }
      : null,
    invoice.paidAtUtc
      ? { atUtc: invoice.paidAtUtc, id: "paid", label: "Paid" }
      : null,
    invoice.issuedAtUtc
      ? { atUtc: invoice.issuedAtUtc, id: "issued", label: "Issued" }
      : null,
    invoice.createdAtUtc
      ? { atUtc: invoice.createdAtUtc, id: "created", label: "Created" }
      : null,
  ];
  return events.filter(
    (event): event is BillingTimelineEvent => event !== null,
  );
}

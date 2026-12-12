import type {
  AdminFinancialDocumentPaymentResponse,
  AdminInvoiceDetailResponse,
  AdminInvoiceSummaryResponse,
  AdminReceiptDetailResponse,
  DocumentPartyResponse,
  FinancialDocumentSubscriptionResponse,
  InvoiceBreakdownResponse,
  InvoiceLineResponse,
  TaxBreakdownResponse,
} from "@template/api-client/admin-financial-documents";
import {
  planLabel,
  type CurrencyPrecision,
  type DocumentBreakdown,
  type DocumentLine,
  type DocumentParty,
  type DocumentPayment,
  type DocumentSubscription,
  type DocumentTax,
} from "./financial-document-parts";
import type { AdminInvoiceDetail, AdminInvoiceRow } from "./invoices-model";
import type { AdminReceiptDetail } from "./receipts-model";

/*
 * Wire contracts to presentation models (CAF-FE-029). Mapping is
 * structural: nothing is computed, defaulted or borrowed between documents.
 * Backend nulls stay null; the invoice and receipt are mapped from their
 * own responses only.
 */

export function mapDocumentParty(party: DocumentPartyResponse): DocumentParty {
  const locality = [
    [party.city, party.region].filter(Boolean).join(", "),
    party.postalCode,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    addressLines: [
      party.addressLine1,
      party.addressLine2,
      locality,
      party.countryCode,
    ].filter((line): line is string => Boolean(line)),
    email: party.email,
    name: party.name,
    phone: party.phone,
    taxIdentifier: party.taxIdentifier,
  };
}

const mapLine = (line: InvoiceLineResponse): DocumentLine => ({ ...line });
const mapTax = (tax: TaxBreakdownResponse): DocumentTax => ({ ...tax });

const mapPayment = (
  payment: AdminFinancialDocumentPaymentResponse,
): DocumentPayment => ({ ...payment });

const mapSubscription = (
  subscription: FinancialDocumentSubscriptionResponse | null,
): DocumentSubscription | null =>
  subscription
    ? {
        periodEndUtc: subscription.periodEndUtc,
        periodStartUtc: subscription.periodStartUtc,
        planLabel: planLabel(
          subscription.planName,
          subscription.billingInterval,
        ),
        subscriptionId: subscription.subscriptionId,
      }
    : null;

const mapBreakdown = (
  breakdown: InvoiceBreakdownResponse | null,
): DocumentBreakdown | null =>
  breakdown
    ? {
        lines: breakdown.lines.map(mapLine),
        subtotal: breakdown.subtotal,
        taxAmount: breakdown.taxAmount,
        taxBreakdown: breakdown.taxBreakdown.map(mapTax),
        total: breakdown.total,
        totalDiscount: breakdown.totalDiscount,
      }
    : null;

export function mapAdminInvoiceRow(
  invoice: AdminInvoiceSummaryResponse,
  decimalPlaces?: CurrencyPrecision,
): AdminInvoiceRow {
  return {
    currencyCode: invoice.currencyCode,
    customerEmail: invoice.customerEmail,
    customerId: null,
    customerName: invoice.customerName,
    decimalPlaces,
    displayStatus: invoice.displayStatus,
    dueAtUtc: invoice.dueAtUtc,
    id: invoice.id,
    invoiceNumber: invoice.number,
    isOverdue: invoice.isOverdue,
    issuedAtUtc: invoice.issuedAtUtc,
    planLabel: planLabel(
      invoice.subscription?.planName,
      invoice.subscription?.billingInterval,
    ),
    receiptId: invoice.receipt?.id ?? null,
    receiptNumber: invoice.receipt?.number ?? null,
    sourceType: invoice.sourceType,
    status: invoice.status,
    subscriptionId: invoice.subscription?.subscriptionId ?? null,
    total: invoice.total,
  };
}

export function mapAdminInvoiceDetail(
  invoice: AdminInvoiceDetailResponse,
  decimalPlaces?: CurrencyPrecision,
): AdminInvoiceDetail {
  const recipient = invoice.recipient
    ? mapDocumentParty(invoice.recipient)
    : null;
  return {
    amountDue: invoice.amountDue,
    amountPaid: invoice.amountPaid,
    billingAccountDisplayName: invoice.billingAccountDisplayName,
    collection: {
      automaticCollection: invoice.payment.automaticCollection
        ? { ...invoice.payment.automaticCollection }
        : null,
      availability: invoice.payment.availability,
      isPayable: invoice.payment.isPayable,
    },
    createdAtUtc: invoice.createdAtUtc,
    currencyCode: invoice.currencyCode,
    customerEmail: recipient?.email ?? null,
    customerId: null,
    customerName: recipient?.name ?? invoice.billingAccountDisplayName,
    decimalPlaces,
    description: invoice.description,
    displayStatus: invoice.displayStatus,
    documentVersion: invoice.documentVersion,
    dueAtUtc: invoice.dueAtUtc,
    id: invoice.id,
    invoiceNumber: invoice.number,
    isOverdue: invoice.isOverdue,
    issuedAtUtc: invoice.issuedAtUtc,
    issuer: invoice.issuer ? mapDocumentParty(invoice.issuer) : null,
    lastStatusTransitionAtUtc: invoice.lastStatusTransitionAtUtc,
    lines: invoice.lines.map(mapLine),
    paidAtUtc: invoice.paidAtUtc,
    planLabel: planLabel(
      invoice.subscription?.planName,
      invoice.subscription?.billingInterval,
    ),
    receipt: invoice.receipt ? { ...invoice.receipt } : null,
    receiptId: invoice.receipt?.id ?? null,
    receiptNumber: invoice.receipt?.number ?? null,
    recipient,
    settlement: invoice.settlement ? mapPayment(invoice.settlement) : null,
    sourcePaymentTransactionId: invoice.sourcePaymentTransactionId,
    sourceType: invoice.sourceType,
    status: invoice.status,
    subscription: mapSubscription(invoice.subscription),
    subscriptionId: invoice.subscription?.subscriptionId ?? null,
    subtotal: invoice.subtotal,
    taxAmount: invoice.taxAmount,
    taxBreakdown: invoice.taxBreakdown.map(mapTax),
    total: invoice.total,
    totalDiscount: invoice.totalDiscount,
    voidReason: invoice.voidReason,
    voidedAtUtc: invoice.voidedAtUtc,
    voidedBy: invoice.voidedBy,
  };
}

export function mapAdminReceiptDetail(
  receipt: AdminReceiptDetailResponse,
  decimalPlaces?: CurrencyPrecision,
): AdminReceiptDetail {
  return {
    amountReceived: receipt.amountReceived,
    billingAccountDisplayName: receipt.billingAccountDisplayName,
    currencyCode: receipt.currencyCode,
    decimalPlaces,
    description: receipt.description,
    documentVersion: receipt.documentVersion,
    id: receipt.id,
    invoice: receipt.invoice ? { ...receipt.invoice } : null,
    invoiceBreakdown: mapBreakdown(receipt.invoiceBreakdown),
    issuedAtUtc: receipt.issuedAtUtc,
    issuer: mapDocumentParty(receipt.issuer),
    paidAtUtc: receipt.paidAtUtc,
    payment: mapPayment(receipt.payment),
    receiptNumber: receipt.number,
    recipient: mapDocumentParty(receipt.recipient),
    source: receipt.source,
    subscription: mapSubscription(receipt.subscription),
    walletTransactionId: receipt.walletTransactionId,
  };
}

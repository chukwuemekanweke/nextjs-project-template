import {
  isSubscriptionReceiptSource,
  type CustomerInvoiceDetailResponse,
  type CustomerReceiptDetailResponse,
  type DocumentPartyResponse,
  type InvoiceBreakdownResponse,
} from "@template/api-client/financial-documents";
import type {
  DocumentAdjustment,
  DocumentLineItem,
  DocumentParty,
  UserInvoice,
  UserReceipt,
} from "./billing-documents-model";

type Precision = number | null | undefined;

function party(source: DocumentPartyResponse): DocumentParty {
  const locality = [
    [source.city, source.region].filter(Boolean).join(", "),
    source.postalCode,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    addressLines: [
      source.addressLine1,
      source.addressLine2,
      locality,
      source.countryCode,
    ].filter((line): line is string => Boolean(line)),
    email: source.email,
    name: source.name,
    phone: source.phone,
    taxIdentifier: source.taxIdentifier,
  };
}

function lineItems(
  breakdown: Pick<InvoiceBreakdownResponse, "lines">,
): DocumentLineItem[] {
  return breakdown.lines.map((line) => {
    return {
      amount: line.total,
      description: line.description,
      detail: null,
      discount: line.discount,
      id: String(line.sequence),
      quantity: line.quantity,
      subtotal: line.subtotal,
      taxAmount: line.taxAmount,
      taxCode: line.taxCode,
      taxPolicyType: line.taxPolicyType,
      taxRate: line.taxRate,
      unitAmount: line.unitAmount,
    };
  });
}

function adjustments(source: {
  totalDiscount: number | string;
}): DocumentAdjustment[] {
  const discount = Number(source.totalDiscount);
  return [
    ...(Number.isFinite(discount) && discount !== 0
      ? [
          {
            amount:
              typeof source.totalDiscount === "number"
                ? -source.totalDiscount
                : `-${source.totalDiscount}`,
            id: "discount",
            label: "Discount",
          },
        ]
      : []),
  ];
}

function taxBreakdown(source: InvoiceBreakdownResponse["taxBreakdown"]) {
  return source.map((tax, index) => ({
    ...tax,
    id: `tax-${index + 1}`,
  }));
}

function subscription(source: CustomerInvoiceDetailResponse["subscription"]) {
  return source
    ? {
        billingInterval: source.billingInterval,
        periodEndUtc: source.periodEndUtc,
        periodStartUtc: source.periodStartUtc,
        planCode: source.planCode,
        planName: source.planName,
      }
    : null;
}

function legalLines(source: DocumentPartyResponse): string[] {
  return [source.taxIdentifier, source.phone].filter((value): value is string =>
    Boolean(value),
  );
}

export function mapCustomerInvoice(
  invoice: CustomerInvoiceDetailResponse,
  decimalPlaces?: Precision,
): UserInvoice | null {
  if (
    invoice.displayStatus === "Draft" ||
    invoice.status === "Draft" ||
    !invoice.issuer ||
    !invoice.recipient ||
    !invoice.issuedAtUtc
  )
    return null;
  return {
    adjustments: adjustments(invoice),
    amountDue: invoice.amountDue,
    amountPaid: invoice.amountPaid,
    billedTo: party(invoice.recipient),
    collection: {
      availability: invoice.payment.availability,
      nextAttemptAtUtc:
        invoice.payment.automaticCollection?.nextAttemptAtUtc ?? null,
      collectionDeadlineUtc:
        invoice.payment.automaticCollection?.collectionDeadlineUtc ?? null,
      renewalStatus: invoice.payment.automaticCollection?.renewalStatus ?? null,
    },
    currencyCode: invoice.currencyCode,
    decimalPlaces,
    dueAtUtc: invoice.dueAtUtc,
    id: invoice.id,
    invoiceNumber: invoice.number,
    issuedAtUtc: invoice.issuedAtUtc,
    issuer: party(invoice.issuer),
    issuerLegalLines: legalLines(invoice.issuer),
    lineItems: lineItems({ lines: invoice.lines }),
    notes: [],
    payment:
      invoice.settlement || invoice.paidAtUtc || invoice.receipt
        ? {
            method:
              [invoice.settlement?.providerName, invoice.settlement?.methodType]
                .filter(Boolean)
                .join(" · ") || null,
            paidAtUtc:
              invoice.settlement?.completedAtUtc ?? invoice.paidAtUtc ?? null,
            receiptId: invoice.receipt?.id ?? null,
            receiptNumber: invoice.receipt?.number ?? null,
            reference: invoice.settlement?.merchantReference ?? null,
          }
        : null,
    periodEndUtc: invoice.subscription?.periodEndUtc ?? null,
    periodStartUtc: invoice.subscription?.periodStartUtc ?? null,
    status: invoice.displayStatus,
    subtotal: invoice.subtotal,
    subscription: subscription(invoice.subscription),
    taxBreakdown: taxBreakdown(invoice.taxBreakdown),
    total: invoice.total,
    voidedAtUtc: invoice.voidedAtUtc,
  };
}

export function mapCustomerReceipt(
  receipt: CustomerReceiptDetailResponse,
  decimalPlaces?: Precision,
): UserReceipt | null {
  if (!isSubscriptionReceiptSource(receipt.source)) return null;
  const breakdown = receipt.invoiceBreakdown;
  return {
    adjustments: breakdown ? adjustments(breakdown) : [],
    amountPaid: receipt.amountReceived,
    currencyCode: receipt.currencyCode,
    decimalPlaces,
    description: receipt.description,
    id: receipt.id,
    invoice: receipt.invoice
      ? { id: receipt.invoice.id, invoiceNumber: receipt.invoice.number }
      : null,
    issuer: party(receipt.issuer),
    issuerLegalLines: legalLines(receipt.issuer),
    issuedAtUtc: receipt.issuedAtUtc,
    kind: "subscription",
    lineItems: breakdown ? lineItems(breakdown) : [],
    notes: breakdown
      ? []
      : ["Invoice breakdown is not available for this receipt."],
    paidAtUtc: receipt.paidAtUtc,
    payer: party(receipt.recipient),
    paymentMethod:
      [receipt.payment.providerName, receipt.payment.methodType]
        .filter(Boolean)
        .join(" · ") || null,
    paymentReference: receipt.payment.merchantReference,
    receiptNumber: receipt.number,
    status: "Payment received",
    subtotal: breakdown?.subtotal ?? null,
    subscription: subscription(receipt.subscription),
    taxBreakdown: taxBreakdown(breakdown?.taxBreakdown ?? []),
    totalPaid: receipt.amountReceived,
    walletReference: null,
  };
}

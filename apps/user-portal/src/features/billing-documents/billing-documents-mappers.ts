import type {
  CustomerInvoiceDetailResponse,
  CustomerReceiptDetailResponse,
  DocumentPartyResponse,
  InvoiceBreakdownResponse,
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
  };
}

function lineItems(
  breakdown: Pick<InvoiceBreakdownResponse, "lines">,
): DocumentLineItem[] {
  return breakdown.lines.map((line) => {
    const quantity = Number(line.quantity);
    return {
      amount: line.total,
      description: line.description,
      detail: line.taxCode || null,
      id: String(line.sequence),
      quantity: Number.isFinite(quantity) ? quantity : null,
      unitAmount: line.unitAmount,
    };
  });
}

function adjustments(source: {
  totalDiscount: number | string;
  taxAmount: number | string;
}): DocumentAdjustment[] {
  const discount = Number(source.totalDiscount);
  const tax = Number(source.taxAmount);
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
    ...(Number.isFinite(tax) && tax !== 0
      ? [{ amount: source.taxAmount, id: "tax", label: "Tax" }]
      : []),
  ];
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
  if (!invoice.issuer || !invoice.recipient || !invoice.issuedAtUtc)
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
    payment: invoice.settlement
      ? {
          method:
            [invoice.settlement.providerName, invoice.settlement.methodType]
              .filter(Boolean)
              .join(" · ") || null,
          paidAtUtc:
            invoice.settlement.completedAtUtc ??
            invoice.paidAtUtc ??
            invoice.issuedAtUtc,
          receiptId: invoice.receipt?.id ?? null,
          receiptNumber: invoice.receipt?.number ?? null,
          reference: invoice.settlement.merchantReference,
        }
      : null,
    periodEndUtc: invoice.subscription?.periodEndUtc ?? null,
    periodStartUtc: invoice.subscription?.periodStartUtc ?? null,
    status: invoice.displayStatus,
    subtotal: invoice.subtotal,
    total: invoice.total,
  };
}

export function mapCustomerReceipt(
  receipt: CustomerReceiptDetailResponse,
  decimalPlaces?: Precision,
): UserReceipt | null {
  if (receipt.source === "WalletTopUp") return null;
  const breakdown = receipt.invoiceBreakdown;
  return {
    adjustments: breakdown ? adjustments(breakdown) : [],
    amountPaid: receipt.amountReceived,
    currencyCode: receipt.currencyCode,
    decimalPlaces,
    id: receipt.id,
    invoice: receipt.invoice
      ? { id: receipt.invoice.id, invoiceNumber: receipt.invoice.number }
      : null,
    issuer: party(receipt.issuer),
    issuerLegalLines: legalLines(receipt.issuer),
    kind: "subscription",
    lineItems: breakdown ? lineItems(breakdown) : [],
    notes: breakdown
      ? []
      : ["The related invoice breakdown is still being prepared."],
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
    totalPaid: receipt.amountReceived,
    walletReference: null,
  };
}

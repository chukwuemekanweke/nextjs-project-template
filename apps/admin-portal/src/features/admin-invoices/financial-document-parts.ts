import type {
  BillingDocumentLineItem,
  BillingDocumentParty,
  BillingDocumentTotal,
} from "@template/dashboard-ui/documents";
import {
  formatMoney,
  normalizeMoneyAmount,
  type MoneyAmount,
} from "@template/ui-core";
import { humanizeStatus } from "../admin-billing-shared/billing-model";

/*
 * Presentation parts shared by the independent invoice and receipt models
 * (CAF-FE-029): persisted party snapshots, lines, tax breakdown, verified
 * payments and document references. Values are shown exactly as the backend
 * persisted them: amounts are actual decimal currency amounts formatted only
 * with `formatMoney` (never rescaled, summed or recomputed), and party
 * snapshots are never refreshed from current profile or branding data.
 */

export type Money = MoneyAmount;

/** Currency precision from the currency directory, when known. */
export type CurrencyPrecision = number | null | undefined;

/** An issuer or recipient exactly as snapshotted on the document. */
export type DocumentParty = Readonly<{
  name: string;
  /** Street lines, then "City, Region Postal", then the country code. */
  addressLines: readonly string[];
  email: string | null;
  phone: string | null;
  taxIdentifier: string | null;
}>;

export type DocumentLine = Readonly<{
  /** Backend sequence; the stable key (lines have no id). */
  sequence: number;
  description: string;
  quantity: Money;
  unitAmount: Money;
  discount: Money;
  subtotal: Money;
  taxPolicyType: string;
  taxCode: string;
  /** Percentage rate (7.5 is 7.5%). */
  taxRate: Money;
  taxAmount: Money;
  total: Money;
}>;

export type DocumentTax = Readonly<{
  taxPolicyType: string;
  taxCode: string;
  taxRate: Money;
  taxableAmount: Money;
  taxAmount: Money;
}>;

/** A verified payment. */
export type DocumentPayment = Readonly<{
  paymentTransactionId: string;
  providerName: string | null;
  methodType: string | null;
  merchantReference: string;
  providerReference: string | null;
  completedAtUtc: string | null;
}>;

/** An issued document's real id and public number. */
export type DocumentReference = Readonly<{ id: string; number: string }>;

export type DocumentSubscription = Readonly<{
  subscriptionId: string;
  /** "Standard · monthly" from the plan reference; `null` when not returned. */
  planLabel: string | null;
  periodStartUtc: string | null;
  periodEndUtc: string | null;
}>;

/** Persisted lines and totals. */
export type DocumentBreakdown = Readonly<{
  subtotal: Money;
  totalDiscount: Money;
  taxAmount: Money;
  total: Money;
  lines: readonly DocumentLine[];
  taxBreakdown: readonly DocumentTax[];
}>;

export const moneyFormatter =
  (currencyCode: string, decimalPlaces: CurrencyPrecision) => (amount: Money) =>
    formatMoney(
      amount,
      currencyCode,
      decimalPlaces === undefined ? {} : { decimalPlaces },
    );

/** A decimal exactly as returned ("1", "2.5"), never rounded. */
export function formatDecimal(value: Money): string {
  return normalizeMoneyAmount(value) ?? String(value);
}

/** True for a zero amount ("0", 0, "0.000000000"). */
export function isZeroAmount(value: Money): boolean {
  return /^-?0(?:\.0*)?$/.test(formatDecimal(value));
}

export function taxLabel(
  tax: Pick<DocumentTax, "taxPolicyType" | "taxCode" | "taxRate">,
): string {
  return tax.taxPolicyType === "ExplicitNoTax"
    ? `No tax (${tax.taxCode})`
    : `${tax.taxCode} (${formatDecimal(tax.taxRate)}%)`;
}

export function partyBlock(
  label: string,
  party: DocumentParty,
): BillingDocumentParty {
  return {
    label,
    lines: [
      ...party.addressLines,
      ...(party.email ? [party.email] : []),
      ...(party.phone ? [party.phone] : []),
      ...(party.taxIdentifier ? [`Tax ID ${party.taxIdentifier}`] : []),
    ],
    name: party.name,
  };
}

/**
 * Line rows: the line subtotal is the amount; discount, tax and the
 * persisted line total are the detail line, so the sheet's totals read
 * consistently without recomputing anything.
 */
export function documentLineItems(
  lines: readonly DocumentLine[],
  money: (amount: Money) => string,
): BillingDocumentLineItem[] {
  return [...lines]
    .sort((a, b) => a.sequence - b.sequence)
    .map((line) => ({
      amount: money(line.subtotal),
      description: line.description,
      detail: [
        isZeroAmount(line.discount) ? null : `Discount ${money(line.discount)}`,
        `${taxLabel(line)}: ${money(line.taxAmount)}`,
        `Line total ${money(line.total)}`,
      ]
        .filter(Boolean)
        .join(" · "),
      id: `line-${line.sequence}`,
      quantity: formatDecimal(line.quantity),
      unitPrice: money(line.unitAmount),
    }));
}

/** Subtotal, discount and one row per persisted tax group, then the total. */
export function breakdownTotals(
  breakdown: Pick<
    DocumentBreakdown,
    "subtotal" | "totalDiscount" | "taxBreakdown" | "taxAmount" | "total"
  >,
  money: (amount: Money) => string,
  totalLabel = "Total",
): BillingDocumentTotal[] {
  return [
    { label: "Subtotal", value: money(breakdown.subtotal) },
    ...(isZeroAmount(breakdown.totalDiscount)
      ? []
      : [{ label: "Discount", value: `−${money(breakdown.totalDiscount)}` }]),
    ...(breakdown.taxBreakdown.length > 0
      ? breakdown.taxBreakdown.map((tax, index) => ({
          id: `tax-${index}`,
          label: taxLabel(tax),
          value: money(tax.taxAmount),
        }))
      : [{ label: "Tax", value: money(breakdown.taxAmount) }]),
    { emphasis: "total", label: totalLabel, value: money(breakdown.total) },
  ];
}

/** "Card" from "card"; unknown method types are shown in words. */
export function paymentMethodLabel(payment: DocumentPayment): string | null {
  const method = payment.methodType ? humanizeStatus(payment.methodType) : null;
  return [payment.providerName, method].filter(Boolean).join(" · ") || null;
}

/** "Standard · monthly", or `null` without a plan name. */
export function planLabel(
  planName: string | null | undefined,
  billingInterval: string | null | undefined,
): string | null {
  if (!planName) return null;
  return billingInterval
    ? `${planName} · ${billingInterval.toLowerCase()}`
    : planName;
}

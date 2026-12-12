import {
  compactMoneyMetric,
  withMetricContext,
  type AdminDetailState,
  type AdminRangePreset,
} from "@/components/admin-patterns";
import {
  demoBillingPayments,
  findDemoSubscription,
  type DemoBillingPayment,
} from "../admin-demo-shared/demo-billing";
import { demoDay, demoRange } from "../admin-demo-shared/demo-calendar";
import {
  DEMO_CURRENCY,
  demoProviders,
  demoTenantName,
  findDemoUser,
} from "../admin-demo-shared/demo-seed";
import type {
  AdminInvoiceDetail,
  AdminInvoiceRow,
  AdminInvoiceSummary,
} from "./invoices-model";

/*
 * SAMPLE DOCUMENTS for the published invoices demo (`/invoices`,
 * `/invoices/[invoiceId]`, `/invoices/[invoiceId]/receipt`). The backend
 * has no invoice or receipt capability (BE-DS-007, DR-160). One sample
 * invoice exists per shared sample subscription payment, so each invoice
 * names an existing sample subscription, customer, plan and provider.
 * Every document is watermarked as not valid; nothing is issued or sent.
 */

export const SAMPLE_DOCUMENT_WATERMARK =
  "SAMPLE — NOT A VALID INVOICE OR RECEIPT";

const VAT_RATE = 0.075;

/** Sample amounts keep NGN's two decimal places. */
const toCurrencyPrecision = (amount: number) => Number(amount.toFixed(2));
const OVERDUE_AFTER_DAYS = 7;

const issuer = {
  addressLines: ["1 Example Street", "Sample City"],
  email: "billing@example.com",
  name: "Sample Issuer Ltd",
};

type DemoInvoice = Readonly<{
  number: string;
  payment: DemoBillingPayment;
}>;

/** Oldest payment gets the lowest number. */
const demoInvoices: readonly DemoInvoice[] = [...demoBillingPayments]
  .reverse()
  .map((payment, index) => ({
    number: String(index + 1).padStart(4, "0"),
    payment,
  }));

const at = (day: string, time: string) => `${day}T${time}:00Z`;

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function invoiceStatus(payment: DemoBillingPayment): string {
  if (payment.status === "Succeeded") return "Paid";
  const due = addDays(payment.day, OVERDUE_AFTER_DAYS);
  return due < demoDay(0) ? "Overdue" : "Due";
}

function customer(payment: DemoBillingPayment) {
  const subscription = findDemoSubscription(payment.subscriptionId)!;
  if (subscription.ownerType === "Tenant") {
    return {
      email: null,
      id: subscription.tenantId,
      name: demoTenantName(subscription.tenantId),
    };
  }
  const user = findDemoUser(subscription.userId ?? "");
  return {
    email: user?.email ?? null,
    id: user?.id ?? null,
    name: user?.displayName ?? null,
  };
}

function toRow(invoice: DemoInvoice): AdminInvoiceRow {
  const { payment } = invoice;
  const subscription = findDemoSubscription(payment.subscriptionId)!;
  const status = invoiceStatus(payment);
  const billedTo = customer(payment);
  return {
    currencyCode: payment.currencyCode,
    customerEmail: billedTo.email,
    customerId: billedTo.id,
    customerName: billedTo.name,
    dueAtUtc: at(addDays(payment.day, OVERDUE_AFTER_DAYS), "00:00"),
    id: `demo-invoice-${invoice.number}`,
    invoiceNumber: `DEMO-INV-${invoice.number}`,
    issuedAtUtc: at(payment.day, "05:58"),
    planLabel: `${subscription.plan.name} · ${subscription.interval.toLowerCase()}`,
    receiptNumber: status === "Paid" ? `DEMO-RCT-${invoice.number}` : null,
    status,
    total: payment.amount,
  };
}

/** Every sample invoice, newest first. */
export const invoicesDemoRows: readonly AdminInvoiceRow[] = [...demoInvoices]
  .reverse()
  .map(toRow);

export type InvoiceDemoFilters = Readonly<{
  status: string;
  range: AdminRangePreset;
}>;

export const DEFAULT_INVOICE_DEMO_FILTERS: InvoiceDemoFilters = {
  range: "90d",
  status: "",
};

/** Rows issued within the range with the chosen status ("" = any). */
export function filterDemoInvoices(
  filters: InvoiceDemoFilters,
): AdminInvoiceRow[] {
  const range = demoRange(filters.range);
  return invoicesDemoRows.filter((row) => {
    const day = row.issuedAtUtc.slice(0, 10);
    return (
      day >= range.start &&
      day <= range.end &&
      (!filters.status || row.status === filters.status)
    );
  });
}

/** Reference KPI tiles over the last 30 days of the demo window. */
export function invoicesDemoSummary(): AdminInvoiceSummary {
  const recent = filterDemoInvoices({ range: "30d", status: "" });
  const total = (rows: readonly AdminInvoiceRow[]) =>
    toCurrencyPrecision(rows.reduce((sum, row) => sum + Number(row.total), 0));
  const unpaid = invoicesDemoRows.filter((row) => row.status !== "Paid");
  return {
    collected: compactMoneyMetric(
      total(recent.filter((row) => row.status === "Paid")),
      DEMO_CURRENCY,
    ),
    invoiced: withMetricContext(
      compactMoneyMetric(total(recent), DEMO_CURRENCY),
      `${recent.length} sample invoices`,
    ),
    outstanding: compactMoneyMetric(total(unpaid), DEMO_CURRENCY),
    overdue: compactMoneyMetric(
      total(unpaid.filter((row) => row.status === "Overdue")),
      DEMO_CURRENCY,
    ),
  };
}

function toDetail(invoice: DemoInvoice): AdminInvoiceDetail {
  const row = toRow(invoice);
  const { payment } = invoice;
  const subscription = findDemoSubscription(payment.subscriptionId)!;
  const provider = demoProviders.find((item) => item.id === payment.providerId);
  const subtotal = toCurrencyPrecision(payment.amount / (1 + VAT_RATE));
  const paid = row.status === "Paid";
  const periodEnd = addDays(
    payment.day,
    subscription.interval === "Yearly" ? 365 : 30,
  );
  const billedTo = customer(payment);
  const issued = row.issuedAtUtc;
  return {
    ...row,
    adjustments: [
      {
        amount: toCurrencyPrecision(payment.amount - subtotal),
        id: "vat",
        label: "VAT (7.5%, sample)",
      },
    ],
    amountDue: paid ? 0 : payment.amount,
    amountPaid: paid ? payment.amount : 0,
    billedTo: {
      addressLines: [demoTenantName(subscription.tenantId) ?? "Sample City"],
      email: billedTo.email,
      name: billedTo.name ?? "Sample customer",
    },
    history: paid
      ? [
          {
            atUtc: at(payment.day, "06:01"),
            id: "paid",
            label: "Marked paid",
            source: `${provider?.name ?? "Sample provider"} (sample)`,
          },
          { atUtc: issued, id: "issued", label: "Invoice issued" },
        ]
      : [
          {
            atUtc: at(payment.day, "06:01"),
            id: "failed",
            label: "Payment attempt failed",
            source: `${provider?.name ?? "Sample provider"} (sample)`,
          },
          { atUtc: issued, id: "issued", label: "Invoice issued" },
        ],
    issuer,
    issuerLegalLines: [
      `${issuer.name} · fictional issuer`,
      "Demonstration document — no tax or legal effect",
    ],
    lineItems: [
      {
        amount: subtotal,
        description: `${subscription.plan.name} plan`,
        detail: `${subscription.interval} subscription · ${subscription.id}`,
        id: "plan",
        quantity: 1,
        unitAmount: subtotal,
      },
    ],
    notes: [
      "Sample document generated for demonstration only.",
      "It is not a valid invoice, receipt or tax document.",
    ],
    payment: paid
      ? {
          method: provider ? `${provider.name} · sample card` : null,
          paidAtUtc: at(payment.day, "06:01"),
          paymentId: null,
          reference: payment.reference,
        }
      : null,
    periodEndUtc: at(periodEnd, "00:00"),
    periodStartUtc: at(payment.day, "00:00"),
    subscriptionId: subscription.id,
    subtotal,
  };
}

/** The sample invoice for an id, or `notFound`. */
export function invoiceDetailDemoState(
  invoiceId: string,
): AdminDetailState<AdminInvoiceDetail> {
  const invoice = demoInvoices.find(
    (candidate) => `demo-invoice-${candidate.number}` === invoiceId,
  );
  return invoice
    ? { record: toDetail(invoice), state: "ready" }
    : { state: "notFound" };
}

/** The paid sample invoice behind a receipt, or `notFound`. */
export function receiptDemoState(
  invoiceId: string,
): AdminDetailState<AdminInvoiceDetail> {
  const state = invoiceDetailDemoState(invoiceId);
  return state.state === "ready" && state.record.receiptNumber
    ? state
    : { state: "notFound" };
}

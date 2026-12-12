import {
  compactMoneyMetric,
  withMetricContext,
} from "@/components/admin-patterns";
import type {
  AdminDetailState,
  AdminListState,
} from "../admin-billing-shared/billing-model";
import {
  mapAdminInvoiceDetail,
  mapAdminReceiptDetail,
} from "./admin-invoices-mappers";
import {
  fixtureDraftInvoiceResponse,
  fixtureInvoiceResponse,
  fixtureReceiptResponse,
  fixtureWalletReceiptResponse,
} from "./invoices-api.preview.fixtures";
import type {
  AdminInvoiceDetail,
  AdminInvoiceRow,
  AdminInvoiceSummary,
} from "./invoices-model";
import type { AdminReceiptDetail } from "./receipts-model";

/*
 * PREVIEW ONLY. Deterministic fixtures for the admin invoice and receipt
 * screens, used only by tests (the isolated harness for these screens and
 * for FE-UI-016). Obviously synthetic customers, numbers and references.
 * Isolated previews carry the sample watermark; live documents never do.
 * Production modules must never import this file
 * (`features/admin-preview-boundaries.test.ts` enforces it).
 */

/** Printed on isolated sample previews only, never on live documents. */
export const SAMPLE_DOCUMENT_WATERMARK =
  "SAMPLE — NOT A VALID INVOICE OR RECEIPT";

function row(
  index: number,
  overrides: Partial<AdminInvoiceRow> = {},
): AdminInvoiceRow {
  const number = String(140 + index).padStart(4, "0");
  return {
    currencyCode: "NGN",
    customerEmail: `customer${index}@fixture.invalid`,
    customerId: null,
    customerName: `Fixture Customer ${index}`,
    displayStatus: "Paid",
    dueAtUtc: `2026-01-${String(17 + index).padStart(2, "0")}T00:00:00Z`,
    id: `inv-fixture-${index}`,
    invoiceNumber: `FIX-INV-${number}`,
    isOverdue: false,
    issuedAtUtc: `2026-01-${String(10 + index).padStart(2, "0")}T09:58:00Z`,
    planLabel: "Fixture Standard · monthly",
    receiptId: `rct-fixture-${index}`,
    receiptNumber: `FIX-RCT-${number}`,
    sourceType: "SubscriptionPurchase",
    status: "Paid",
    subscriptionId: `sub-fixture-${index}`,
    total: 15_000,
    ...overrides,
  };
}

const unpaid = { receiptId: null, receiptNumber: null } as const;

const rows: readonly AdminInvoiceRow[] = [
  row(1),
  row(2, { ...unpaid, displayStatus: "Issued", status: "Issued" }),
  row(3, {
    ...unpaid,
    displayStatus: "Overdue",
    isOverdue: true,
    status: "Issued",
  }),
  row(4, { ...unpaid, displayStatus: "Void", status: "Void" }),
  row(5, {
    customerEmail: null,
    customerName: null,
    dueAtUtc: null,
    planLabel: null,
    subscriptionId: null,
  }),
  row(6, { displayStatus: "ProviderReview", status: "ProviderReview" }),
  row(7, {
    ...unpaid,
    displayStatus: "Draft",
    dueAtUtc: null,
    invoiceNumber: null,
    issuedAtUtc: null,
    status: "Draft",
    total: "12500.50",
  }),
];

export function fixtureInvoiceList(
  list: readonly AdminInvoiceRow[] = rows,
): AdminListState<AdminInvoiceRow> {
  return {
    page: 1,
    pageSize: 20,
    rows: list,
    state: "ready",
    totalItems: list.length,
    totalPages: 1,
  };
}

const unavailable = {
  reason: "Not available yet.",
  state: "unavailable",
} as const;

export const unavailableInvoiceSummary: AdminInvoiceSummary = {
  collected: unavailable,
  invoiced: unavailable,
  outstanding: unavailable,
  overdue: unavailable,
};

export const fixtureInvoiceSummary: AdminInvoiceSummary = {
  collected: compactMoneyMetric(61_000, "NGN"),
  invoiced: withMetricContext(
    compactMoneyMetric(64_000, "NGN"),
    "FIXTURE · 7 invoices",
  ),
  outstanding: compactMoneyMetric(2120, "NGN"),
  overdue: compactMoneyMetric(950, "NGN"),
};

/** A paid NGN 12,500.50 invoice with snapshots, settlement and receipt. */
export function fixtureInvoiceDetail(
  overrides: Partial<AdminInvoiceDetail> = {},
): AdminInvoiceDetail {
  return {
    ...mapAdminInvoiceDetail(fixtureInvoiceResponse(), 2),
    ...overrides,
  };
}

const issuedUnpaid = {
  amountDue: "12500.50",
  amountPaid: 0,
  collection: {
    automaticCollection: {
      collectionDeadlineUtc: "2026-11-26T00:00:00Z",
      nextAttemptAtUtc: "2026-11-20T08:00:00Z",
      renewalStatus: "AwaitingCollection",
    },
    availability: "AutomaticCollection",
    isPayable: false,
  },
  paidAtUtc: null,
  receipt: null,
  receiptId: null,
  receiptNumber: null,
  settlement: null,
} as const;

export function fixtureReceiptDetail(
  overrides: Partial<AdminReceiptDetail> = {},
): AdminReceiptDetail {
  return {
    ...mapAdminReceiptDetail(fixtureReceiptResponse(), 2),
    ...overrides,
  };
}

/** Every list state, by name, for the browser harness and FE-UI-016. */
export const invoiceListPreviews: Readonly<
  Record<string, AdminListState<AdminInvoiceRow>>
> = {
  empty: fixtureInvoiceList([]),
  error: { state: "error" },
  forbidden: { permission: "financial-documents.read", state: "forbidden" },
  loading: { state: "loading" },
  ready: fixtureInvoiceList(),
  unavailable: {
    reason: "The backend has no invoice API yet.",
    state: "unavailable",
  },
};

/** Every detail state, by name. */
export const invoiceDetailPreviews: Readonly<
  Record<string, AdminDetailState<AdminInvoiceDetail>>
> = {
  draft: {
    record: mapAdminInvoiceDetail(fixtureDraftInvoiceResponse(), 2),
    state: "ready",
  },
  error: { state: "error" },
  forbidden: { permission: "financial-documents.read", state: "forbidden" },
  issued: {
    record: fixtureInvoiceDetail({
      ...issuedUnpaid,
      displayStatus: "Issued",
      status: "Issued",
    }),
    state: "ready",
  },
  loading: { state: "loading" },
  notFound: { state: "notFound" },
  overdue: {
    record: fixtureInvoiceDetail({
      ...issuedUnpaid,
      displayStatus: "Overdue",
      isOverdue: true,
      status: "Issued",
    }),
    state: "ready",
  },
  paid: { record: fixtureInvoiceDetail(), state: "ready" },
  unavailable: {
    reason: "The backend has no invoice API yet.",
    state: "unavailable",
  },
  void: {
    record: fixtureInvoiceDetail({
      ...issuedUnpaid,
      collection: {
        automaticCollection: null,
        availability: "Void",
        isPayable: false,
      },
      displayStatus: "Void",
      status: "Void",
      voidReason: "Issued in error",
      voidedAtUtc: "2026-11-13T08:00:00Z",
      voidedBy: "Fixture Administrator",
    }),
    state: "ready",
  },
};

/** Every receipt state, by name. */
export const receiptPreviews: Readonly<
  Record<string, AdminDetailState<AdminReceiptDetail>>
> = {
  error: { state: "error" },
  forbidden: { permission: "financial-documents.read", state: "forbidden" },
  invoiceLinked: { record: fixtureReceiptDetail(), state: "ready" },
  loading: { state: "loading" },
  notFound: { state: "notFound" },
  notIssued: {
    reason: "No receipt has been issued for this invoice yet.",
    state: "unavailable",
  },
  walletTopUp: {
    record: mapAdminReceiptDetail(fixtureWalletReceiptResponse(), 2),
    state: "ready",
  },
};

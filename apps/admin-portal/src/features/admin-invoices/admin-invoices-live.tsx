"use client";
import { PdfRequest } from "./pdf-request";

import { isApiError } from "@template/api-client";
import type {
  AdminInvoiceDetailResponse,
  AdminReceiptDetailResponse,
} from "@template/api-client/admin-financial-documents";
import {
  isFinancialDocumentId,
  useAdminInvoiceDetail,
  useAdminInvoicesList,
  useAdminReceiptDetail,
} from "@template/api-react/admin-financial-documents";
import { useCurrentPermissions } from "@template/api-react/authentication";
import { useCurrencies } from "@template/api-react/reference-data";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  forbiddenRequestDetails,
  readErrorMessage,
  type AdminMetric,
} from "@/components/admin-patterns";
import { branding } from "@/config/env";
import type {
  AdminDetailState,
  AdminOptionsState,
} from "../admin-billing-shared/billing-model";
import {
  mapAdminInvoiceDetail,
  mapAdminInvoiceRow,
  mapAdminReceiptDetail,
} from "./admin-invoices-mappers";
import type { CurrencyPrecision } from "./financial-document-parts";
import { InvoiceDetailScreen } from "./invoice-detail";
import { InvoiceReceiptScreen } from "./invoice-receipt";
import type { AdminInvoiceSummary } from "./invoices-model";
import { InvoicesScreen } from "./invoices-list";
import {
  invoiceDetailHref,
  invoiceFiltersToSearchParams,
  invoiceListQuery,
  invoiceReceiptHref,
  isValidCustomRange,
  parseInvoiceFilters,
  resolveInvoiceIssuedRange,
  safeInvoicesReturnTo,
  type InvoiceListFilters,
} from "./invoices-url";
import type { AdminReceiptDetail } from "./receipts-model";

/*
 * Live admin invoices and receipts (CAF-FE-029): the authoritative
 * administrative financial-document reads through the authenticated BFF.
 * No sample data and no fallback: failures show their state. Aggregate KPI
 * figures have no backend source and stay unavailable (never computed from
 * loaded pages). The receipt is read by its own id, taken from the invoice's
 * receipt reference, and shown only when the two records agree.
 */

const PERMISSION = "financial-documents.read";

const unavailableInvoiceMetric: AdminMetric = {
  reason: "Invoice aggregate reporting is not available yet.",
  state: "unavailable",
};

export const UNAVAILABLE_INVOICE_SUMMARY: AdminInvoiceSummary = {
  collected: unavailableInvoiceMetric,
  invoiced: unavailableInvoiceMetric,
  outstanding: unavailableInvoiceMetric,
  overdue: unavailableInvoiceMetric,
};

const isForbidden = (error: unknown) =>
  isApiError(error) && error.kind === "forbidden";
const isNotFound = (error: unknown) =>
  isApiError(error) && error.kind === "not-found";

function failureState(error: unknown, fallback: string) {
  return isForbidden(error)
    ? ({
        permission: PERMISSION,
        requestDetails: forbiddenRequestDetails(error),
        state: "forbidden",
      } as const)
    : ({ message: readErrorMessage(error, fallback), state: "error" } as const);
}

/** Currency directory precision and filter options (codes, history kept). */
function useCurrencyDirectory() {
  const currencies = useCurrencies();
  const precision = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const currency of currencies.data ?? []) {
      map.set(currency.currencyCode, currency.decimalPlaces);
    }
    return (code: string): CurrencyPrecision =>
      map.has(code) ? map.get(code) : undefined;
  }, [currencies.data]);
  const options: AdminOptionsState = currencies.isPending
    ? { state: "loading" }
    : currencies.isError
      ? { message: "Currencies could not be loaded.", state: "error" }
      : {
          options: [
            ...new Map(
              currencies.data.map((currency) => [
                currency.currencyCode,
                {
                  label: currency.isActive
                    ? currency.currencyCode
                    : `${currency.currencyCode} (inactive)`,
                  value: currency.currencyCode,
                },
              ]),
            ).values(),
          ],
          state: "ready",
        };
  return { options, precision };
}

/**
 * Related-record links follow the caller's effective permissions when known
 * (read from the shell's shared query without starting another poll). While
 * they are unknown, links are shown and the destination answers with its
 * own 403, as navigation does.
 */
function useRelatedLinks() {
  const permissions = useCurrentPermissions({ enabled: false }).data
    ?.permissions;
  const can = (permission: string) =>
    !permissions || permissions.includes(permission);
  return {
    canExport: permissions?.includes("financial-documents.read"),
    paymentHref: can("payments.read")
      ? (id: string) => `/payments/${encodeURIComponent(id)}`
      : undefined,
    subscriptionHref: can("subscriptions.read")
      ? (id: string) => `/subscriptions/${encodeURIComponent(id)}`
      : undefined,
  };
}

type SearchValues = Readonly<{ number: string; customer: string }>;

const sameSearch = (a: SearchValues | null, b: SearchValues) =>
  a !== null && a.number === b.number && a.customer === b.customer;

/**
 * The live list. One mounted composition for the whole visit: search
 * inputs keep focus and caret while their values are debounced into the
 * URL, and the query (with its cursor sequence) follows the URL only.
 */
export function AdminInvoicesLive() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const committed = parseInvoiceFilters(params);
  const committedSearch: SearchValues = {
    customer: committed.customer,
    number: committed.number,
  };
  // Fixed for this view, so rolling presets resolve to the same UTC days
  // while further pages load.
  const [now] = useState(() => new Date());
  // What the search inputs show; ahead of the URL while a debounce waits.
  const [search, setSearch] = useState<SearchValues>(committedSearch);
  // The URL search values last seen, and the ones this view last wrote.
  const [seen, setSeen] = useState<SearchValues>(committedSearch);
  const [written, setWritten] = useState<SearchValues | null>(null);
  if (!sameSearch(seen, committedSearch)) {
    setSeen(committedSearch);
    if (!sameSearch(written, committedSearch)) {
      // Changed elsewhere (back/forward, a link): the URL wins, and any
      // pending debounce for older input is dropped with it.
      setSearch(committedSearch);
      setWritten(null);
    }
  }

  // The newest committed filters, for a debounce that fires later.
  const latest = useRef(committed);
  useEffect(() => {
    latest.current = committed;
  });

  const navigate = useCallback(
    (filters: InvoiceListFilters) => {
      const query = invoiceFiltersToSearchParams(filters).toString();
      router.replace(`${pathname}${query ? `?${query}` : ""}`, {
        scroll: false,
      });
    },
    [pathname, router],
  );

  // Searches are debounced into the URL on top of the newest committed
  // filters, so a pending search never overwrites a later selection.
  useEffect(() => {
    if (
      search.number === committed.number &&
      search.customer === committed.customer
    ) {
      return;
    }
    const timeout = window.setTimeout(() => {
      setWritten(search);
      navigate({ ...latest.current, ...search });
    }, 400);
    return () => window.clearTimeout(timeout);
  }, [search, committed.number, committed.customer, navigate]);

  const initialFilters = committed;
  const query = invoiceListQuery(initialFilters, now);
  const list = useAdminInvoicesList(query);
  const currencies = useCurrencyDirectory();
  const { precision } = currencies;
  const rows = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages ?? [])
      .flatMap((page) => page.items)
      .filter((invoice) => {
        if (seen.has(invoice.id)) return false;
        seen.add(invoice.id);
        return true;
      })
      .map((invoice) =>
        mapAdminInvoiceRow(invoice, precision(invoice.currencyCode)),
      );
  }, [precision, list.data]);

  const state = list.isPending
    ? ({ state: "loading" } as const)
    : list.isError && (isForbidden(list.error) || !list.data)
      ? failureState(list.error, "Invoices could not be loaded.")
      : ({
          // Required by the shared list state; the pager is not rendered
          // for cursor lists, so these are never shown as totals.
          page: 1,
          pageSize: rows.length || query.limit!,
          rows,
          state: "ready",
          totalPages: 1,
        } as const);
  const listHref = `${pathname}${params.size ? `?${params}` : ""}`;

  return (
    <InvoicesScreen
      currencyOptions={currencies.options}
      detailHref={(row) => invoiceDetailHref(row.id, listHref)}
      filters={{ ...initialFilters, ...search }}
      hasNextPage={list.hasNextPage}
      issuedRange={resolveInvoiceIssuedRange(initialFilters, now)}
      loadMoreError={
        list.isFetchNextPageError
          ? "The next invoice page could not be loaded."
          : undefined
      }
      loadingMore={list.isFetchingNextPage}
      onFiltersChange={(next) => {
        if (
          next.number !== search.number ||
          next.customer !== search.customer
        ) {
          setSearch({ customer: next.customer, number: next.number });
          return;
        }
        // The screen applies only complete, valid custom ranges; anything
        // else never reaches the URL or the backend.
        if (next.range === "custom" && !isValidCustomRange(next)) return;
        // Commits any pending search with the selection.
        if (!sameSearch(committedSearch, search)) setWritten(search);
        navigate(next);
      }}
      onLoadMore={() => void list.fetchNextPage()}
      onRetry={() => void list.refetch()}
      state={state}
      summary={UNAVAILABLE_INVOICE_SUMMARY}
    />
  );
}

/** GUIDs compare without regard to letter case. */
const sameDocumentId = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();

const MISMATCHED_INVOICE =
  "The invoice returned does not match the requested invoice, so it is not shown.";

/**
 * Relationships the backend guarantees between an invoice and the receipt
 * it references (the receipt is found by the invoice's verified settlement
 * payment within the same tenant, and issuance requires the same billing
 * account and currency). Returns what disagrees; empty when consistent. A
 * missing receipt backlink is allowed (issuance is asynchronous), and the
 * receipt's payment is compared only with the settlement payment, never
 * with the invoice's originating payment.
 */
export function receiptRelationshipMismatches(
  invoice: AdminInvoiceDetailResponse,
  receipt: AdminReceiptDetailResponse,
): string[] {
  const reference = invoice.receipt;
  return [
    reference && sameDocumentId(receipt.id, reference.id)
      ? null
      : "receipt reference",
    sameDocumentId(receipt.tenantId, invoice.tenantId) ? null : "tenant",
    sameDocumentId(receipt.billingAccountId, invoice.billingAccountId)
      ? null
      : "billing account",
    receipt.currencyCode.toUpperCase() === invoice.currencyCode.toUpperCase()
      ? null
      : "currency",
    receipt.invoice === null || sameDocumentId(receipt.invoice.id, invoice.id)
      ? null
      : "invoice backlink",
    invoice.settlement === null ||
    sameDocumentId(
      receipt.payment.paymentTransactionId,
      invoice.settlement.paymentTransactionId,
    )
      ? null
      : "settlement payment",
  ].filter((mismatch): mismatch is string => mismatch !== null);
}

export function invoiceDetailState(
  invoiceId: string,
  query: Readonly<{
    data?: AdminInvoiceDetailResponse;
    error: unknown;
    isError: boolean;
    isPending: boolean;
  }>,
  precision: (code: string) => CurrencyPrecision,
): AdminDetailState<ReturnType<typeof mapAdminInvoiceDetail>> {
  if (!isFinancialDocumentId(invoiceId)) return { state: "notFound" };
  if (query.isError) {
    return isNotFound(query.error)
      ? { state: "notFound" }
      : failureState(query.error, "The invoice could not be loaded.");
  }
  if (query.isPending || !query.data) return { state: "loading" };
  if (!sameDocumentId(query.data.id, invoiceId)) {
    return { message: MISMATCHED_INVOICE, state: "error" };
  }
  return {
    record: mapAdminInvoiceDetail(
      query.data,
      precision(query.data.currencyCode),
    ),
    state: "ready",
  };
}

export function AdminInvoiceDetailLive({
  invoiceId,
}: Readonly<{ invoiceId: string }>) {
  const params = useSearchParams();
  const backHref = safeInvoicesReturnTo(params.get("returnTo"));
  const query = useAdminInvoiceDetail(invoiceId);
  const currencies = useCurrencyDirectory();
  const links = useRelatedLinks();
  return (
    <InvoiceDetailScreen
      pdfAction={
        links.canExport &&
        query.data?.number?.trim() &&
        query.data.status !== "Draft" &&
        query.data.displayStatus !== "Draft" ? (
          <PdfRequest kind="invoice" id={invoiceId} key={invoiceId} />
        ) : null
      }
      backHref={backHref}
      brandName={branding.productName}
      onRetry={() => void query.refetch()}
      paymentHref={links.paymentHref}
      receiptHref={(id) => invoiceReceiptHref(id, backHref)}
      state={invoiceDetailState(invoiceId, query, currencies.precision)}
      subscriptionHref={links.subscriptionHref}
    />
  );
}

type ReadResult<T> = Readonly<{
  data?: T;
  error: unknown;
  isError: boolean;
  isPending: boolean;
}>;

export type ReceiptViewState = Readonly<{
  /** What a non-ready state is about. */
  subject: "Invoice" | "Receipt";
  state: AdminDetailState<AdminReceiptDetail>;
  /**
   * Which read a retry repeats: the source of the failure or of the bad
   * data (`both` when two records disagree).
   */
  retry: "invoice" | "receipt" | "both";
  linkNotice?: string;
}>;

/**
 * The nested receipt page's state from the invoice read and the dependent
 * receipt read. Distinguishes a missing or forbidden invoice, an invoice
 * without a receipt, a missing or forbidden receipt, a failed read and a
 * receipt that does not belong to the invoice.
 */
export function receiptViewState(
  invoiceId: string,
  invoice: ReadResult<AdminInvoiceDetailResponse>,
  receipt: ReadResult<AdminReceiptDetailResponse>,
  precision: (code: string) => CurrencyPrecision,
): ReceiptViewState {
  const fromInvoice = (
    state: AdminDetailState<AdminReceiptDetail>,
  ): ReceiptViewState => ({ retry: "invoice", state, subject: "Invoice" });
  const fromReceipt = (
    state: AdminDetailState<AdminReceiptDetail>,
    linkNotice?: string,
  ): ReceiptViewState => ({
    linkNotice,
    retry: "receipt",
    state,
    subject: "Receipt",
  });

  if (!isFinancialDocumentId(invoiceId)) {
    return fromInvoice({ state: "notFound" });
  }
  if (invoice.isError) {
    return fromInvoice(
      isNotFound(invoice.error)
        ? { state: "notFound" }
        : failureState(invoice.error, "The invoice could not be loaded."),
    );
  }
  if (invoice.isPending || !invoice.data) {
    return fromReceipt({ state: "loading" });
  }
  if (!sameDocumentId(invoice.data.id, invoiceId)) {
    return fromInvoice({ message: MISMATCHED_INVOICE, state: "error" });
  }
  const reference = invoice.data.receipt;
  if (!reference) {
    return {
      retry: "invoice",
      state: {
        reason:
          invoice.data.displayStatus === "Paid"
            ? "No receipt has been issued for this invoice yet. Receipts are issued after the verified payment is recorded, which can take a little while."
            : "No receipt has been issued for this invoice. A receipt is issued only for a verified payment.",
        state: "unavailable",
      },
      subject: "Receipt",
    };
  }
  if (!isFinancialDocumentId(reference.id)) {
    // The bad id comes from the invoice: only a fresh invoice can fix it.
    return {
      retry: "invoice",
      state: {
        message:
          "The invoice's receipt reference is not valid, so no receipt is shown.",
        state: "error",
      },
      subject: "Receipt",
    };
  }
  if (receipt.isError) {
    return fromReceipt(
      isNotFound(receipt.error)
        ? { state: "notFound" }
        : failureState(receipt.error, "The receipt could not be loaded."),
    );
  }
  if (receipt.isPending || !receipt.data) {
    return fromReceipt({ state: "loading" });
  }
  const record = receipt.data;
  const mismatches = receiptRelationshipMismatches(invoice.data, record);
  if (mismatches.length > 0) {
    return {
      retry: "both",
      state: {
        message: `This receipt does not match this invoice (${mismatches.join(", ")}), so it is not shown.`,
        state: "error",
      },
      subject: "Receipt",
    };
  }
  return fromReceipt(
    {
      record: mapAdminReceiptDetail(record, precision(record.currencyCode)),
      state: "ready",
    },
    record.invoice === null
      ? `This receipt does not reference its invoice yet (issuance is asynchronous). It is shown because invoice ${invoice.data.number ?? invoice.data.id} lists it as its receipt.`
      : undefined,
  );
}

export function AdminInvoiceReceiptLive({
  invoiceId,
}: Readonly<{ invoiceId: string }>) {
  const params = useSearchParams();
  const backHref = safeInvoicesReturnTo(params.get("returnTo"));
  const invoice = useAdminInvoiceDetail(invoiceId);
  // Dependent read: idle until the invoice names a valid receipt id, and
  // never for a failed invoice read.
  const receiptId = invoice.isError ? null : invoice.data?.receipt?.id;
  const receipt = useAdminReceiptDetail(receiptId);
  const receiptReadable = isFinancialDocumentId(receiptId);
  const currencies = useCurrencyDirectory();
  const links = useRelatedLinks();
  const view = receiptViewState(
    invoiceId,
    invoice,
    receipt,
    currencies.precision,
  );
  return (
    <InvoiceReceiptScreen
      pdfAction={
        links.canExport && receiptReadable && receiptId ? (
          <PdfRequest kind="receipt" id={receiptId} key={receiptId} />
        ) : null
      }
      brandName={branding.productName}
      fallbackLabel={view.subject}
      invoiceHref={invoiceDetailHref(invoiceId, backHref)}
      invoiceLabel={invoice.data?.number ?? "Invoice"}
      linkNotice={view.linkNotice}
      onRetry={() => {
        if (view.retry !== "receipt") void invoice.refetch();
        // Never run the dependent read by hand without a valid receipt id.
        if (view.retry !== "invoice" && receiptReadable) {
          void receipt.refetch();
        }
      }}
      paymentHref={links.paymentHref}
      state={view.state}
      subscriptionHref={links.subscriptionHref}
    />
  );
}

"use client";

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
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  forbiddenRequestDetails,
  readErrorMessage,
  resolveUtcRange,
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
    paymentHref: can("payments.read")
      ? (id: string) => `/payments/${encodeURIComponent(id)}`
      : undefined,
    subscriptionHref: can("subscriptions.read")
      ? (id: string) => `/subscriptions/${encodeURIComponent(id)}`
      : undefined,
  };
}

export function AdminInvoicesLive() {
  const params = useSearchParams();
  const parsed = parseInvoiceFilters(params);
  return (
    <AdminInvoicesContent
      initialFilters={parsed}
      key={`${parsed.number}\u0000${parsed.customer}`}
    />
  );
}

function AdminInvoicesContent({
  initialFilters,
}: Readonly<{ initialFilters: InvoiceListFilters }>) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // Fixed for this view, so rolling presets resolve to the same UTC days
  // while further pages load.
  const [now] = useState(() => new Date());
  const [draftSearch, setDraftSearch] = useState({
    customer: initialFilters.customer,
    number: initialFilters.number,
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

  // Searches are debounced into the URL; the query follows the URL only.
  useEffect(() => {
    if (
      draftSearch.number === initialFilters.number &&
      draftSearch.customer === initialFilters.customer
    ) {
      return;
    }
    const timeout = window.setTimeout(
      () => navigate({ ...initialFilters, ...draftSearch }),
      400,
    );
    return () => window.clearTimeout(timeout);
  }, [draftSearch, initialFilters, navigate]);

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
      filters={{ ...initialFilters, ...draftSearch }}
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
          next.number !== draftSearch.number ||
          next.customer !== draftSearch.customer
        ) {
          setDraftSearch({ customer: next.customer, number: next.number });
          return;
        }
        if (next.range === "custom" && (!next.from || !next.to)) {
          const range = resolveUtcRange("30d", now);
          navigate({ ...next, from: range.start, to: range.end });
          return;
        }
        if (next.range === "custom" && !isValidCustomRange(next)) return;
        navigate(next);
      }}
      onLoadMore={() => void list.fetchNextPage()}
      onRetry={() => void list.refetch()}
      state={state}
      summary={UNAVAILABLE_INVOICE_SUMMARY}
    />
  );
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
  /** Which read a retry repeats. */
  retry: "invoice" | "receipt";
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
    return fromReceipt({
      message:
        "The invoice's receipt reference is not valid, so no receipt is shown.",
      state: "error",
    });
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
  if (
    record.id !== reference.id ||
    (record.invoice !== null && record.invoice.id !== invoice.data.id)
  ) {
    return fromReceipt({
      message:
        "This receipt does not belong to this invoice, so it is not shown.",
      state: "error",
    });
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
  const receipt = useAdminReceiptDetail(
    invoice.isError ? null : invoice.data?.receipt?.id,
  );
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
      brandName={branding.productName}
      fallbackLabel={view.subject}
      invoiceHref={invoiceDetailHref(invoiceId, backHref)}
      invoiceLabel={invoice.data?.number ?? "Invoice"}
      linkNotice={view.linkNotice}
      onRetry={() =>
        void (view.retry === "invoice" ? invoice.refetch() : receipt.refetch())
      }
      paymentHref={links.paymentHref}
      state={view.state}
      subscriptionHref={links.subscriptionHref}
    />
  );
}

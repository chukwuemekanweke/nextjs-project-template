"use client";
import { PdfRequest } from "./pdf-request";

import { isApiError } from "@template/api-client";
import {
  isCustomerInvoiceDisplayStatus,
  isSubscriptionReceiptSource,
  type CustomerInvoiceSummaryResponse,
  type CustomerReceiptSummaryResponse,
} from "@template/api-client/financial-documents";
import {
  isFinancialDocumentId,
  useCustomerInvoiceDetail,
  useCustomerInvoicesList,
  useCustomerReceiptDetail,
  useCustomerReceiptsList,
} from "@template/api-react/financial-documents";
import { useCurrencies } from "@template/api-react/reference-data";
import { DashboardHeader } from "@template/dashboard-ui";
import {
  Badge,
  Card,
  CursorPager,
  DataTable,
  ErrorState,
  Skeleton,
  formatMoney,
  useCursorNavigation,
  type TableColumn,
} from "@template/ui-core";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { billingRoutes, resolveBillingOwnerType } from "@/config/billing";
import { branding } from "@/config/env";
import { parseDocumentDateRange } from "./billing-document-date-range";
import { billingDocumentListHref } from "./billing-document-list-state";
import {
  mapCustomerInvoice,
  mapCustomerReceipt,
} from "./billing-documents-mappers";
import {
  describeInvoiceStatus,
  formatDocumentDate,
  type DocumentReadState,
} from "./billing-documents-model";
import { InvoiceDetailScreen } from "./invoice-detail-screen";
import { ReceiptDetailScreen } from "./receipt-detail-screen";

const LIMIT = 20;
type Precision = number | null | undefined;

function usePrecision() {
  const currencies = useCurrencies();
  return useMemo(() => {
    const values = new Map(
      (currencies.data ?? []).map((currency) => [
        currency.currencyCode.toUpperCase(),
        currency.decimalPlaces,
      ]),
    );
    return (currencyCode: string): Precision =>
      values.get(currencyCode.toUpperCase());
  }, [currencies.data]);
}

function useListNavigation(resetKey: string) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const cursor = params.get("cursor") || undefined;
  const href = (
    nextCursor?: string,
    changes: Record<string, string | undefined> = {},
  ) => billingDocumentListHref(pathname, params, nextCursor, changes);
  const navigation = useCursorNavigation({
    cursor,
    onCursorChange: (next) => router.push(href(next), { scroll: false }),
    resetKey,
  });
  return { cursor, href, navigation, params, router };
}

function StatusBadge({ status }: { status: string }) {
  const described = describeInvoiceStatus(status);
  return <Badge tone={described.tone}>{described.label}</Badge>;
}

function ListFrame<T extends { id: string }>({
  caption,
  columns,
  cursor,
  empty,
  error,
  isFetching,
  isPending,
  nextCursor,
  onFirst,
  onNext,
  onPrevious,
  onRetry,
  rows,
}: {
  caption: string;
  columns: ReadonlyArray<TableColumn<T>>;
  cursor?: string;
  empty: string;
  error: unknown;
  isFetching: boolean;
  isPending: boolean;
  nextCursor?: string | null;
  onFirst: string;
  onNext: () => void;
  onPrevious: () => void;
  onRetry: () => void;
  rows?: T[];
}) {
  if (isPending) {
    return (
      <Card aria-busy="true" className="space-y-3 p-4 md:p-6">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </Card>
    );
  }
  if (!rows) {
    return (
      <Card>
        <ErrorState
          action={
            cursor ? <Link href={onFirst}>Back to first page</Link> : undefined
          }
          description={isApiError(error) ? error.safeMessage : undefined}
          onRetry={onRetry}
          retrying={isFetching}
          title={`We couldn't load ${caption.toLowerCase()}`}
        />
      </Card>
    );
  }
  return (
    <Card className="min-w-0 overflow-hidden">
      <div
        aria-busy={isFetching || undefined}
        className={isFetching ? "opacity-60 transition" : undefined}
      >
        <DataTable
          caption={caption}
          columns={columns}
          emptyMessage={empty}
          keyField={(row) => row.id}
          mobileLayout="stack"
          rows={rows}
          variant="embedded"
        />
      </div>
      {cursor && rows.length === 0 ? (
        <p className="text-small px-4 pb-3 text-center md:px-6">
          <Link
            className="text-brand-ink font-medium hover:underline"
            href={onFirst}
          >
            Back to first page
          </Link>
        </p>
      ) : null}
      {cursor || nextCursor ? (
        <CursorPager
          hasNextPage={Boolean(nextCursor)}
          hasPreviousPage={Boolean(cursor)}
          loading={isFetching}
          onNext={onNext}
          onPrevious={onPrevious}
          resultCount={rows.length}
        />
      ) : null}
    </Card>
  );
}

export function CustomerInvoicesLive() {
  const owner = resolveBillingOwnerType();
  const currentParams = useSearchParams();
  const nav = useListNavigation(
    `invoices:${currentParams.get("status") ?? ""}:${currentParams.get("from") ?? ""}:${currentParams.get("to") ?? ""}`,
  );
  const status = nav.params.get("status") || undefined;
  const from = nav.params.get("from");
  const to = nav.params.get("to");
  const dateRange = parseDocumentDateRange(from, to);
  const invoiceStatus =
    status && isCustomerInvoiceDisplayStatus(status) ? status : undefined;
  const filterError =
    dateRange.error ??
    (status && !invoiceStatus
      ? "The invoice status filter is invalid."
      : undefined);
  const query = useCustomerInvoicesList(
    {
      billingAccountOwnerType: owner,
      cursor: nav.cursor,
      issuedFromUtc: dateRange.issuedFromUtc,
      issuedToUtc: dateRange.issuedToUtc,
      limit: LIMIT,
      status: invoiceStatus,
    },
    !filterError,
  );
  const precision = usePrecision();
  const columns = useMemo<
    ReadonlyArray<TableColumn<CustomerInvoiceSummaryResponse>>
  >(
    () => [
      {
        header: "Invoice",
        cell: (item) => <span className="font-mono">{item.number}</span>,
      },
      { header: "Description", cell: (item) => item.description ?? "—" },
      {
        header: "Issued",
        cell: (item) => formatDocumentDate(item.issuedAtUtc) ?? "—",
      },
      {
        header: "Due",
        cell: (item) => formatDocumentDate(item.dueAtUtc) ?? "—",
      },
      {
        header: "Status",
        cell: (item) => <StatusBadge status={item.displayStatus} />,
      },
      {
        header: "Total",
        align: "right",
        cell: (item) =>
          formatMoney(item.total, item.currencyCode, {
            decimalPlaces: precision(item.currencyCode),
          }),
      },
      {
        header: "Amount due",
        align: "right",
        cell: (item) =>
          formatMoney(item.amountDue, item.currencyCode, {
            decimalPlaces: precision(item.currencyCode),
          }),
      },
      {
        header: "Action",
        cell: (item) => (
          <Link
            className="text-brand-ink font-medium hover:underline"
            href={billingRoutes.invoice(item.id)}
          >
            View invoice
          </Link>
        ),
      },
    ],
    [precision],
  );
  const update = (name: string, value: string) =>
    nav.router.replace(nav.href(undefined, { [name]: value || undefined }), {
      scroll: false,
    });
  return (
    <section className="mx-auto grid max-w-6xl gap-5 md:gap-6">
      <DashboardHeader
        description="Review issued invoices and their collection state."
        title="Invoices"
      />
      <Card className="flex flex-wrap gap-3 p-4 md:p-6">
        <label className="grid gap-1 text-sm">
          Status
          <select
            className="border-border bg-surface rounded-md border px-3 py-2"
            onChange={(event) => update("status", event.target.value)}
            value={status ?? ""}
          >
            <option value="">All statuses</option>
            <option>Issued</option>
            <option>Overdue</option>
            <option>Paid</option>
            <option>Void</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Issued from
          <input
            className="border-border bg-surface rounded-md border px-3 py-2"
            onChange={(event) => update("from", event.target.value)}
            type="date"
            value={from ?? ""}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Issued to
          <input
            className="border-border bg-surface rounded-md border px-3 py-2"
            onChange={(event) => update("to", event.target.value)}
            type="date"
            value={to ?? ""}
          />
        </label>
        <Link
          className="text-brand-ink ml-auto self-end font-medium hover:underline"
          href={billingRoutes.receipts}
        >
          View receipts
        </Link>
      </Card>
      {filterError ? (
        <Card>
          <ErrorState
            action={
              <Link
                href={nav.href(undefined, {
                  from: undefined,
                  status: undefined,
                  to: undefined,
                })}
              >
                Clear invalid filters
              </Link>
            }
            description={filterError}
            title="Check the invoice filters"
          />
        </Card>
      ) : (
        <ListFrame
          caption="Invoices"
          columns={columns}
          cursor={nav.cursor}
          empty={
            nav.cursor
              ? "No invoices on this page."
              : "No invoices match these filters."
          }
          error={query.error}
          isFetching={query.isFetching}
          isPending={query.isPending}
          nextCursor={query.data?.nextCursor}
          onFirst={nav.href()}
          onNext={() => nav.navigation.next(query.data?.nextCursor ?? null)}
          onPrevious={nav.navigation.previous}
          onRetry={() => void query.refetch()}
          rows={query.data?.items}
        />
      )}
    </section>
  );
}

export function CustomerReceiptsLive() {
  const owner = resolveBillingOwnerType();
  const currentParams = useSearchParams();
  const nav = useListNavigation(
    `receipts:${currentParams.get("source") ?? ""}:${currentParams.get("from") ?? ""}:${currentParams.get("to") ?? ""}`,
  );
  const rawSource = nav.params.get("source");
  const source =
    rawSource && isSubscriptionReceiptSource(rawSource)
      ? rawSource
      : "SubscriptionPurchase";
  const from = nav.params.get("from");
  const to = nav.params.get("to");
  const dateRange = parseDocumentDateRange(from, to);
  const filterError =
    dateRange.error ??
    (rawSource && !isSubscriptionReceiptSource(rawSource)
      ? "The receipt source filter is invalid."
      : undefined);
  const query = useCustomerReceiptsList(
    {
      billingAccountOwnerType: owner,
      cursor: nav.cursor,
      issuedFromUtc: dateRange.issuedFromUtc,
      issuedToUtc: dateRange.issuedToUtc,
      limit: LIMIT,
      source,
    },
    !filterError,
  );
  const precision = usePrecision();
  const columns = useMemo<
    ReadonlyArray<TableColumn<CustomerReceiptSummaryResponse>>
  >(
    () => [
      {
        header: "Receipt",
        cell: (item) => <span className="font-mono">{item.number}</span>,
      },
      { header: "Description", cell: (item) => item.description },
      {
        header: "Source",
        cell: (item) =>
          item.source === "SubscriptionRenewal"
            ? "Subscription renewal"
            : "Subscription purchase",
      },
      {
        header: "Issued",
        cell: (item) => formatDocumentDate(item.issuedAtUtc) ?? "—",
      },
      {
        header: "Payment date",
        cell: (item) => formatDocumentDate(item.paidAtUtc) ?? "—",
      },
      {
        header: "Amount received",
        align: "right",
        cell: (item) =>
          formatMoney(item.amountReceived, item.currencyCode, {
            decimalPlaces: precision(item.currencyCode),
          }),
      },
      { header: "Provider", cell: (item) => item.payment.providerName ?? "—" },
      {
        header: "Action",
        cell: (item) => (
          <Link
            className="text-brand-ink font-medium hover:underline"
            href={billingRoutes.receipt(item.id)}
          >
            View receipt
          </Link>
        ),
      },
    ],
    [precision],
  );
  return (
    <section className="mx-auto grid max-w-6xl gap-5 md:gap-6">
      <DashboardHeader
        description="Proof of completed subscription payments."
        title="Receipts"
      />
      <Card className="flex flex-wrap items-center gap-3 p-4 md:p-6">
        <Link
          className={
            source === "SubscriptionPurchase"
              ? "text-brand-ink font-semibold"
              : "text-fg-muted"
          }
          href={nav.href(undefined, { source: "SubscriptionPurchase" })}
        >
          Purchases
        </Link>
        <Link
          className={
            source === "SubscriptionRenewal"
              ? "text-brand-ink font-semibold"
              : "text-fg-muted"
          }
          href={nav.href(undefined, { source: "SubscriptionRenewal" })}
        >
          Renewals
        </Link>
        <label className="grid gap-1 text-sm">
          Issued from
          <input
            className="border-border bg-surface rounded-md border px-3 py-2"
            onChange={(event) =>
              nav.router.replace(
                nav.href(undefined, { from: event.target.value || undefined }),
                { scroll: false },
              )
            }
            type="date"
            value={from ?? ""}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Issued to
          <input
            className="border-border bg-surface rounded-md border px-3 py-2"
            onChange={(event) =>
              nav.router.replace(
                nav.href(undefined, { to: event.target.value || undefined }),
                { scroll: false },
              )
            }
            type="date"
            value={to ?? ""}
          />
        </label>
        <Link
          className="text-brand-ink ml-auto font-medium hover:underline"
          href={billingRoutes.invoices}
        >
          View invoices
        </Link>
      </Card>
      {filterError ? (
        <Card>
          <ErrorState
            action={
              <Link
                href={nav.href(undefined, {
                  from: undefined,
                  source: undefined,
                  to: undefined,
                })}
              >
                Clear invalid filters
              </Link>
            }
            description={filterError}
            title="Check the receipt filters"
          />
        </Card>
      ) : (
        <ListFrame
          caption="Receipts"
          columns={columns}
          cursor={nav.cursor}
          empty={
            nav.cursor
              ? "No receipts on this page."
              : "No subscription receipts yet."
          }
          error={query.error}
          isFetching={query.isFetching}
          isPending={query.isPending}
          nextCursor={query.data?.nextCursor}
          onFirst={nav.href()}
          onNext={() => nav.navigation.next(query.data?.nextCursor ?? null)}
          onPrevious={nav.navigation.previous}
          onRetry={() => void query.refetch()}
          rows={query.data?.items}
        />
      )}
    </section>
  );
}

function detailState<T extends { id: string }, Document>(
  id: string,
  query: { data?: T; error: unknown; isError: boolean; isPending: boolean },
  map: (value: T) => Document | null,
): DocumentReadState<Document> {
  if (!isFinancialDocumentId(id)) return { state: "notFound" };
  if (query.isPending) return { state: "loading" };
  if (query.isError)
    return isApiError(query.error) && query.error.kind === "not-found"
      ? { state: "notFound" }
      : { state: "error" };
  if (!query.data || query.data.id.toLowerCase() !== id.toLowerCase())
    return { state: "notFound" };
  const document = map(query.data);
  return document ? { document, state: "ready" } : { state: "notFound" };
}

export function CustomerInvoiceDetailLive({
  invoiceId,
}: {
  invoiceId: string;
}) {
  const owner = resolveBillingOwnerType();
  const query = useCustomerInvoiceDetail(owner, invoiceId);
  const precision = usePrecision();
  const state = detailState(invoiceId, query, (value) =>
    mapCustomerInvoice(value, precision(value.currencyCode)),
  );
  return (
    <InvoiceDetailScreen
      pdfAction={
        query.data?.number?.trim() &&
        query.data.status !== "Draft" &&
        query.data.displayStatus !== "Draft" ? (
          <PdfRequest kind="invoice" id={invoiceId} key={invoiceId} />
        ) : null
      }
      back={{ href: billingRoutes.invoices, label: "All invoices" }}
      brandName={branding.productName}
      onRetry={() => void query.refetch()}
      receiptHref={billingRoutes.receipt}
      refreshing={query.isFetching}
      state={state}
    />
  );
}

export function CustomerReceiptDetailLive({
  receiptId,
}: {
  receiptId: string;
}) {
  const owner = resolveBillingOwnerType();
  const query = useCustomerReceiptDetail(owner, receiptId);
  const precision = usePrecision();
  const state = detailState(receiptId, query, (value) =>
    mapCustomerReceipt(value, precision(value.currencyCode)),
  );
  return (
    <ReceiptDetailScreen
      pdfAction={
        state.state === "ready" ? (
          <PdfRequest kind="receipt" id={receiptId} key={receiptId} />
        ) : null
      }
      back={{ href: billingRoutes.receipts, label: "All receipts" }}
      brandName={branding.productName}
      invoiceHref={billingRoutes.invoice}
      onRetry={() => void query.refetch()}
      state={state}
    />
  );
}

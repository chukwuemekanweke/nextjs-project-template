"use client";

import type { BillingHistoryItemResponse } from "@template/api-client/subscriptions";
import {
  DEFAULT_BILLING_HISTORY_LIMIT,
  useBillingHistory,
} from "@template/api-react/subscriptions";
import { useCurrencies } from "@template/api-react/reference-data";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  CheckIcon,
  CopyIcon,
  DataTable,
  ErrorState,
  CursorPager,
  Skeleton,
  formatMoney,
  useCursorNavigation,
  type TableColumn,
} from "@template/ui-core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { billingRoutes, resolveBillingOwnerType } from "@/config/billing";
import {
  describeBillingLoadError,
  describePaymentStatus,
  formatBillingDate,
} from "@/lib/billing-display";
import { formatBillingPeriod } from "@/lib/billing-presentation";
import { abbreviateReference } from "@/lib/billing-view";
import { StatusBadge } from "./billing-ui";

export function billingHistoryCursorHref(
  cursor: string | undefined,
  basePath: string = billingRoutes.overview,
): string {
  return cursor
    ? `${basePath}?${new URLSearchParams({ cursor }).toString()}`
    : basePath;
}

/** Backend period boundaries only; never derived from the plan interval. */
export function billingPeriod(item: BillingHistoryItemResponse): string {
  return (
    formatBillingPeriod(item.billingPeriodStartUtc, item.billingPeriodEndUtc) ??
    "—"
  );
}

/** Copies text, resolving `false` instead of throwing when unavailable. */
export async function copyText(
  text: string,
  clipboard: Pick<Clipboard, "writeText"> | undefined = typeof navigator ===
  "undefined"
    ? undefined
    : navigator.clipboard,
): Promise<boolean> {
  if (!clipboard) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function MerchantReference({ reference }: Readonly<{ reference: string }>) {
  const [feedback, setFeedback] = useState<"copied" | "failed">();

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(undefined), 2_000);
    return () => clearTimeout(timer);
  }, [feedback]);

  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono text-xs" title={reference}>
        {abbreviateReference(reference)}
      </span>
      <button
        aria-label={`Copy reference ${reference}`}
        className="text-fg-subtle hover:text-brand-ink focus-visible:outline-focus rounded-sm p-1 focus-visible:outline-2"
        data-reference={reference}
        onClick={() => {
          void copyText(reference).then((copied) =>
            setFeedback(copied ? "copied" : "failed"),
          );
        }}
        type="button"
      >
        {feedback === "copied" ? (
          <CheckIcon className="text-success" size="xs" />
        ) : (
          <CopyIcon size="xs" />
        )}
      </button>
      <span aria-live="polite" className="sr-only">
        {feedback === "copied"
          ? "Reference copied"
          : feedback === "failed"
            ? "Reference could not be copied"
            : ""}
      </span>
    </span>
  );
}

const nowrap = "whitespace-nowrap";

type CurrencyPrecision = (currencyCode: string) => number | null | undefined;

export function createBillingHistoryColumns(
  precision: CurrencyPrecision,
): ReadonlyArray<TableColumn<BillingHistoryItemResponse>> {
  return [
    {
      header: "Date",
      className: nowrap,
      cell: (item) =>
        item.paidAtUtc ? (
          formatBillingDate(item.paidAtUtc)
        ) : (
          <span>
            {formatBillingDate(item.createdAtUtc)}
            <span className="text-caption text-fg-subtle block">Not paid</span>
          </span>
        ),
    },
    { header: "Plan", className: nowrap, cell: (item) => item.planName },
    { header: "Billing period", className: nowrap, cell: billingPeriod },
    {
      header: "Amount",
      align: "right",
      className: nowrap,
      cell: (item) => (
        <span className="text-fg font-medium tabular-nums">
          {formatMoney(item.amount, item.currencyCode, {
            decimalPlaces: precision(item.currencyCode),
          })}
        </span>
      ),
    },
    {
      header: "Status",
      className: nowrap,
      cell: (item) => {
        const status = describePaymentStatus(item.paymentStatus);
        return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
      },
    },
    {
      header: "Provider",
      className: nowrap,
      cell: (item) => item.paymentProviderName,
    },
    {
      header: "Reference",
      className: nowrap,
      cell: (item) => <MerchantReference reference={item.merchantReference} />,
    },
    {
      header: "Documents",
      className: nowrap,
      cell: (item) => {
        const documents = [
          item.invoiceId ? (
            <Link
              key="invoice"
              className="text-brand-ink font-medium hover:underline"
              href={billingRoutes.invoice(item.invoiceId)}
            >
              View invoice
            </Link>
          ) : null,
          item.paidAtUtc && !item.invoiceId ? (
            <span
              key="invoice-unavailable"
              className="text-caption text-fg-subtle"
            >
              Invoice not yet available
            </span>
          ) : null,
          item.receiptId ? (
            <Link
              key="receipt"
              className="text-brand-ink font-medium hover:underline"
              href={billingRoutes.receipt(item.receiptId)}
            >
              View receipt
            </Link>
          ) : null,
          item.paidAtUtc && !item.receiptId ? (
            <span
              key="receipt-unavailable"
              className="text-caption text-fg-subtle"
            >
              Receipt not yet available
            </span>
          ) : null,
        ].filter(Boolean);
        return documents.length ? (
          <span className="flex flex-wrap gap-3">{documents}</span>
        ) : (
          "—"
        );
      },
    },
  ];
}

export const billingHistoryColumns = createBillingHistoryColumns(
  () => undefined,
);

export function BillingHistoryCard({
  basePath = billingRoutes.overview,
  heading = true,
  cursor,
}: Readonly<{
  basePath?: string;
  /** Hide the card title when the page heading already names the table. */
  heading?: boolean;
  cursor?: string;
}>) {
  const router = useRouter();
  const ownerType = resolveBillingOwnerType();
  const currencies = useCurrencies();
  const columns = useMemo(() => {
    const values = new Map(
      (currencies.data ?? []).map((currency) => [
        currency.currencyCode.toUpperCase(),
        currency.decimalPlaces,
      ]),
    );
    return createBillingHistoryColumns((currencyCode) =>
      values.get(currencyCode.toUpperCase()),
    );
  }, [currencies.data]);
  const history = useBillingHistory(ownerType, {
    cursor,
    limit: DEFAULT_BILLING_HISTORY_LIMIT,
  });
  const cursorNavigation = useCursorNavigation({
    cursor,
    onCursorChange: (nextCursor) =>
      router.push(billingHistoryCursorHref(nextCursor, basePath), {
        scroll: false,
      }),
    resetKey: `${ownerType}:${DEFAULT_BILLING_HISTORY_LIMIT}`,
  });

  return (
    <Card
      aria-labelledby="billing-history-heading"
      className="min-w-0 overflow-hidden"
      role="region"
    >
      <CardHeader>
        <div className="min-w-0">
          <CardTitle
            as="h3"
            className={heading ? undefined : "sr-only"}
            id="billing-history-heading"
          >
            Billing history
          </CardTitle>
          <CardDescription>
            Initial purchases and renewal attempts, newest first, including
            payments that did not complete.
          </CardDescription>
        </div>
        <div className="flex items-center gap-3">
          {basePath === billingRoutes.overview ? (
            <Link
              className="text-small text-brand-ink font-medium hover:underline"
              href={billingRoutes.history}
            >
              View all
            </Link>
          ) : null}
        </div>
      </CardHeader>
      {history.isPending ? (
        <div
          aria-busy="true"
          aria-label="Loading billing history"
          className="space-y-3 p-4 md:p-6"
          role="status"
        >
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : history.isError && !history.data ? (
        <ErrorState
          // A rejected continuation cursor would fail again on retry.
          action={
            cursor ? (
              <Link
                className="text-small text-brand-ink font-medium hover:underline"
                href={billingHistoryCursorHref(undefined, basePath)}
              >
                Back to first page
              </Link>
            ) : undefined
          }
          description={describeBillingLoadError(
            history.error,
            "billing history",
          )}
          onRetry={() => void history.refetch()}
          retrying={history.isFetching}
          title="We couldn't load your billing history"
        />
      ) : (
        <>
          <div
            aria-busy={history.isPlaceholderData || undefined}
            className={
              history.isPlaceholderData ? "opacity-60 transition" : undefined
            }
          >
            <DataTable
              caption="Billing history"
              columns={columns}
              emptyMessage={
                history.data.items.length === 0 && !cursor
                  ? "No billing activity yet."
                  : "No billing activity on this page."
              }
              keyField={(item) => item.paymentTransactionId}
              mobileLayout="stack"
              rows={history.data.items}
              variant="embedded"
            />
          </div>
          {cursor && history.data.items.length === 0 ? (
            <p className="text-small px-4 pb-3 text-center md:px-6">
              <Link
                className="text-brand-ink font-medium hover:underline"
                href={billingHistoryCursorHref(undefined, basePath)}
              >
                Back to first page
              </Link>
            </p>
          ) : null}
          {cursor || history.data.nextCursor ? (
            <CursorPager
              hasNextPage={history.data.nextCursor !== null}
              hasPreviousPage={Boolean(cursor)}
              loading={history.isPlaceholderData}
              onNext={() => cursorNavigation.next(history.data.nextCursor)}
              onPrevious={cursorNavigation.previous}
              resultCount={history.data.items.length}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}

"use client";

import { isApiError } from "@template/api-client";
import type {
  SubscriptionAnalyticsRenewalRecord,
  SubscriptionAnalyticsSubscription,
} from "@template/api-client/admin-subscription-analytics";
import {
  useSubscriptionAnalyticsRenewalRecords,
  useSubscriptionAnalyticsSubscriptions,
} from "@template/api-react/admin-subscription-analytics";
import {
  Badge,
  Button,
  Chip,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  InboxIcon,
  Pager,
  type TableColumn,
} from "@template/ui-core";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  adminReadFailure,
  AdminSectionForbidden,
  supportReference,
  type AdminForbiddenState,
} from "@/components/admin-patterns";
import { formatAnalyticsAmount } from "../admin-analytics-shared/analytics-money";
import {
  formatUtcDate,
  formatUtcDateTime,
} from "../admin-billing-shared/billing-model";
import {
  describeSubscriptionStatus,
  ownerTypeLabel,
} from "../admin-subscriptions/subscriptions-model";
import {
  drillDownCriteria,
  drillDownDescription,
  drillDownEmptyMessage,
  drillDownKey,
  drillDownTitle,
  renewalsDrillDownQuery,
  subscriptionsDrillDownQuery,
  type DrillDownCriterion,
  type DrillDownFilterLabels,
  type RenewalsDrillDown,
  type SubscriptionAnalyticsDrillDown,
  type SubscriptionsDrillDown,
} from "./subscription-analytics-drilldown";
import type {
  SubscriptionAnalyticsCurrency,
  SubscriptionAnalyticsFilters,
} from "./subscription-analytics-model";

/*
 * Drill-down dialog (CAF-FE-017): the records behind one figure, without
 * leaving the dashboard. The dashboard's filters are inherited and shown;
 * the criteria that define the figure cannot be removed. Pages come from
 * the backend cursor (newest first) and its total; nothing is filtered or
 * counted here. The dialog is read-only: management happens on the
 * subscription details page.
 */

export const DRILL_DOWN_PAGE_SIZE = 10;
const SUBSCRIPTIONS_READ_PERMISSION = "subscriptions.read";
const DETAIL_PATH = "/subscriptions";

export type DrillDownState<Row> =
  | Readonly<{ state: "loading"; page: number }>
  | AdminForbiddenState
  | Readonly<{ state: "error"; message: string }>
  | Readonly<{
      state: "ready";
      rows: readonly Row[];
      totalCount: number;
      page: number;
      pageSize: number;
      hasNextPage: boolean;
    }>;

type DrillDownRead<T> = Readonly<{
  data: T | undefined;
  error: unknown;
  isPending: boolean;
}>;

type DrillDownPage<Row> = Readonly<{
  items: readonly Row[];
  totalCount: number;
  nextCursor: string | null;
}>;

/** One message per failure class; 403 is its own state (record access). */
export function drillDownReadState<Row>(
  read: DrillDownRead<DrillDownPage<Row>>,
  page: number,
): DrillDownState<Row> {
  if (read.isPending) return { page, state: "loading" };
  const error = read.error;
  if (error || !read.data) {
    const reference = supportReference(error);
    if (isApiError(error) && error.status === 403) {
      // The drill-down lists' backend policy (`subscriptions.read`), not the
      // analytics permission that let the totals load.
      const failure = adminReadFailure(error, {
        fallback: "",
        permission: SUBSCRIPTIONS_READ_PERMISSION,
      });
      if (failure.state === "forbidden") return failure;
    }
    if (isApiError(error) && error.kind === "unauthorized") {
      return {
        message:
          "Your session has expired. Sign in again to view these records.",
        state: "error",
      };
    }
    if (isApiError(error) && error.kind === "validation") {
      return {
        message: `These filters were not accepted. Adjust the dashboard filters and try again.${reference}`,
        state: "error",
      };
    }
    if (
      isApiError(error) &&
      (error.kind === "network" || error.kind === "timeout")
    ) {
      return {
        message:
          "These records could not be reached. Check your connection and try again.",
        state: "error",
      };
    }
    return {
      message: `These records could not be loaded. Try again shortly.${reference}`,
      state: "error",
    };
  }
  return {
    hasNextPage: Boolean(read.data.nextCursor),
    page,
    pageSize: DRILL_DOWN_PAGE_SIZE,
    rows: read.data.items,
    state: "ready",
    totalCount: read.data.totalCount,
  };
}

/* ------------------------------------------------------------------------ */
/* Dialog                                                                    */
/* ------------------------------------------------------------------------ */

export function SubscriptionDrillDownDialog({
  currencies,
  drillDown,
  filters,
  labels,
  onClose,
}: Readonly<{
  currencies: ReadonlyMap<string, SubscriptionAnalyticsCurrency>;
  /** `null` while closed: no drill-down read runs. */
  drillDown: SubscriptionAnalyticsDrillDown | null;
  filters: SubscriptionAnalyticsFilters;
  labels: DrillDownFilterLabels;
  onClose: () => void;
}>) {
  return (
    <Dialog
      className="md:max-w-5xl"
      closeLabel="Close records"
      description={drillDown ? drillDownDescription(drillDown) : undefined}
      footer={
        <Button onClick={onClose} variant="secondary">
          Close
        </Button>
      }
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open={drillDown !== null}
      title={drillDown ? drillDownTitle(drillDown) : ""}
    >
      {drillDown?.kind === "subscriptions" ? (
        <SubscriptionsDrillDownBody
          currencies={currencies}
          drillDown={drillDown}
          filters={filters}
          key={drillDownKey(drillDown)}
          labels={labels}
        />
      ) : drillDown?.kind === "renewals" ? (
        <RenewalsDrillDownBody
          currencies={currencies}
          drillDown={drillDown}
          filters={filters}
          key={drillDownKey(drillDown)}
          labels={labels}
        />
      ) : null}
    </Dialog>
  );
}

/**
 * Cursor paging: the stack holds the cursor of every page reached, so
 * "Previous" returns to a page already loaded (from the query cache).
 * Keyed by the drill-down, so another figure starts again at page one.
 */
function useCursorPages() {
  const [cursors, setCursors] = useState<readonly (string | undefined)[]>([
    undefined,
  ]);
  return {
    cursor: cursors.at(-1),
    next: (cursor: string | null | undefined) => {
      if (cursor) setCursors([...cursors, cursor]);
    },
    page: cursors.length,
    previous: () => {
      if (cursors.length > 1) setCursors(cursors.slice(0, -1));
    },
  };
}

function SubscriptionsDrillDownBody({
  currencies,
  drillDown,
  filters,
  labels,
}: Readonly<{
  currencies: ReadonlyMap<string, SubscriptionAnalyticsCurrency>;
  drillDown: SubscriptionsDrillDown;
  filters: SubscriptionAnalyticsFilters;
  labels: DrillDownFilterLabels;
}>) {
  const pages = useCursorPages();
  const read = useSubscriptionAnalyticsSubscriptions(
    {
      ...subscriptionsDrillDownQuery(drillDown, filters),
      cursor: pages.cursor,
      limit: DRILL_DOWN_PAGE_SIZE,
    },
    { enabled: true },
  );
  return (
    <DrillDownRecords
      caption={drillDownTitle(drillDown)}
      columns={subscriptionDrillDownColumns(drillDown, currencies)}
      criteria={drillDownCriteria(drillDown, labels)}
      emptyMessage={drillDownEmptyMessage(drillDown)}
      keyField={(row) => row.subscriptionId}
      noun="subscriptions"
      onNext={() => pages.next(read.data?.nextCursor)}
      onPrevious={pages.previous}
      onRetry={() => void read.refetch()}
      state={drillDownReadState(read, pages.page)}
    />
  );
}

function RenewalsDrillDownBody({
  currencies,
  drillDown,
  filters,
  labels,
}: Readonly<{
  currencies: ReadonlyMap<string, SubscriptionAnalyticsCurrency>;
  drillDown: RenewalsDrillDown;
  filters: SubscriptionAnalyticsFilters;
  labels: DrillDownFilterLabels;
}>) {
  const pages = useCursorPages();
  const read = useSubscriptionAnalyticsRenewalRecords(
    {
      ...renewalsDrillDownQuery(drillDown, filters),
      cursor: pages.cursor,
      limit: DRILL_DOWN_PAGE_SIZE,
    },
    { enabled: true },
  );
  return (
    <DrillDownRecords
      caption={drillDownTitle(drillDown)}
      columns={renewalDrillDownColumns(drillDown, currencies)}
      criteria={drillDownCriteria(drillDown, labels)}
      emptyMessage={drillDownEmptyMessage(drillDown)}
      keyField={(row) => row.renewalId}
      noun="renewals"
      onNext={() => pages.next(read.data?.nextCursor)}
      onPrevious={pages.previous}
      onRetry={() => void read.refetch()}
      state={drillDownReadState(read, pages.page)}
    />
  );
}

/* ------------------------------------------------------------------------ */
/* Presentation                                                              */
/* ------------------------------------------------------------------------ */

/** Filter summary, record count, table and pager for one drill-down. */
export function DrillDownRecords<Row>({
  caption,
  columns,
  criteria,
  emptyMessage,
  keyField,
  noun,
  onNext,
  onPrevious,
  onRetry,
  state,
}: Readonly<{
  caption: string;
  columns: readonly TableColumn<Row>[];
  criteria: readonly DrillDownCriterion[];
  emptyMessage: string;
  keyField: (row: Row) => string;
  noun: string;
  onNext?: () => void;
  onPrevious?: () => void;
  onRetry?: () => void;
  state: DrillDownState<Row>;
}>) {
  let error: ReactNode;
  if (state.state === "error") {
    error = (
      <ErrorState
        description={state.message}
        onRetry={onRetry}
        title={`Couldn't load these ${noun}`}
      />
    );
  }

  return (
    <div className="grid gap-4" data-drill-down={caption}>
      <ul aria-label="Records shown" className="flex flex-wrap gap-2">
        {criteria.map((criterion) => (
          <li key={criterion.label}>
            <Chip
              className={
                criterion.defining
                  ? "border-brand text-brand-ink bg-transparent"
                  : undefined
              }
              data-criterion={criterion.label}
              data-defining={criterion.defining || undefined}
            >
              {`${criterion.label}: ${criterion.value}`}
            </Chip>
          </li>
        ))}
      </ul>
      {state.state === "forbidden" ? (
        <div className="border-border rounded-xl border p-4">
          <AdminSectionForbidden
            permission={state.permission}
            requestDetails={state.requestDetails}
            resourceLabel={`Viewing the ${noun} behind these totals`}
          />
        </div>
      ) : (
        <>
          {state.state === "ready" ? (
            <p className="text-fg font-semibold" role="status">
              {`${countFormat.format(state.totalCount)} matching ${state.totalCount === 1 ? noun.replace(/s$/, "") : noun}`}
            </p>
          ) : null}
          <div className="border-border overflow-hidden rounded-xl border">
            <DataTable
              caption={caption}
              columns={columns}
              empty={<EmptyState icon={<InboxIcon />} title={emptyMessage} />}
              error={error}
              keyField={keyField}
              loading={state.state === "loading"}
              loadingLabel={
                state.state === "loading" && state.page > 1
                  ? `Loading page ${state.page}`
                  : `Loading ${noun}`
              }
              loadingRows={3}
              mobileLayout="stack"
              rows={state.state === "ready" ? state.rows : []}
              scrollRegion
              variant="embedded"
            />
            {state.state === "ready" &&
            (state.page > 1 || state.hasNextPage) ? (
              <Pager
                label={`${caption} pages`}
                onPageChange={(target) =>
                  target > state.page ? onNext?.() : onPrevious?.()
                }
                page={state.page}
                pageSize={state.pageSize}
                totalItems={state.totalCount}
                totalPages={
                  state.hasNextPage
                    ? Math.max(
                        state.page + 1,
                        Math.ceil(state.totalCount / state.pageSize),
                      )
                    : state.page
                }
              />
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

const countFormat = new Intl.NumberFormat("en-US");

function DateCell({ value }: Readonly<{ value: string | null | undefined }>) {
  const text = formatUtcDate(value);
  return text && value ? (
    <time className="whitespace-nowrap" dateTime={value}>
      {text}
    </time>
  ) : (
    <span className="text-fg-subtle">—</span>
  );
}

function OwnerCell({
  name,
  ownerType,
  tenantName,
}: Readonly<{ name: string; ownerType: string; tenantName: string }>) {
  return (
    <div className="min-w-[160px]">
      <span className="text-fg font-medium break-words">
        {name || "Owner not available"}
      </span>
      <div className="text-caption text-fg-subtle">
        {`${ownerTypeLabel(ownerType)} · ${tenantName}`}
      </div>
    </div>
  );
}

function DetailLink({
  subscriptionId,
  label,
}: Readonly<{ subscriptionId: string; label: string }>) {
  return (
    <Link
      className="text-brand-ink font-medium whitespace-nowrap hover:underline focus-visible:underline"
      href={`${DETAIL_PATH}/${encodeURIComponent(subscriptionId)}`}
    >
      View details
      <span className="sr-only">{` for ${label}`}</span>
    </Link>
  );
}

/** Amounts in the record's own currency and display precision. */
function amount(
  value: number | string | null,
  currencyId: string,
  currencyCode: string,
  currencies: ReadonlyMap<string, SubscriptionAnalyticsCurrency>,
): ReactNode {
  if (value === null || value === undefined || !currencyCode) {
    return <span className="text-fg-subtle">Not available</span>;
  }
  return (
    <span className="whitespace-nowrap tabular-nums">
      {formatAnalyticsAmount(
        value,
        currencyCode,
        currencies.get(currencyId)?.decimalPlaces,
      )}
    </span>
  );
}

const shortId = (id: string) => id.slice(0, 8);

export function subscriptionDrillDownColumns(
  drillDown: SubscriptionsDrillDown,
  currencies: ReadonlyMap<string, SubscriptionAnalyticsCurrency>,
): TableColumn<SubscriptionAnalyticsSubscription>[] {
  const date = (
    header: string,
    pick: (row: SubscriptionAnalyticsSubscription) => string | null,
  ): TableColumn<SubscriptionAnalyticsSubscription> => ({
    cell: (row) => <DateCell value={pick(row)} />,
    header,
  });
  const dates: TableColumn<SubscriptionAnalyticsSubscription>[] =
    drillDown.metric === "Churned"
      ? [
          date("Ended", (row) => row.endedAtUtc ?? row.entitlementEndUtc),
          date("Cancelled", (row) => row.cancelledAtUtc),
        ]
      : drillDown.metric === "CancelAtPeriodEnd"
        ? [
            date(
              "Cancellation requested",
              (row) => row.cancellationRequestedAtUtc,
            ),
            date("Period end", (row) => row.currentPeriodEndUtc),
          ]
        : drillDown.metric === "New"
          ? [
              date("Created", (row) => row.createdAtUtc),
              date("Next renewal", (row) => row.nextBillingAtUtc),
            ]
          : [
              date("Created", (row) => row.createdAtUtc),
              date("Period end", (row) => row.currentPeriodEndUtc),
              date("Next renewal", (row) => row.nextBillingAtUtc),
            ];

  return [
    {
      cell: (row) => (
        <div>
          <OwnerCell
            name={row.billingAccountDisplayName}
            ownerType={row.billingAccountOwnerType}
            tenantName={row.tenantName}
          />
          <div
            className="text-caption text-fg-subtle font-mono"
            title={row.subscriptionId}
          >
            {shortId(row.subscriptionId)}
          </div>
        </div>
      ),
      header: "Subscription",
    },
    {
      cell: (row) => (
        <div>
          <span className="text-fg font-semibold">{row.planName}</span>
          {row.billingInterval ? (
            <div className="text-caption text-fg-subtle">
              {row.billingInterval}
            </div>
          ) : null}
        </div>
      ),
      header: "Plan",
    },
    {
      cell: (row) => {
        const status = describeSubscriptionStatus({
          cancelAtPeriodEnd: row.cancelAtPeriodEnd,
          lifecycleStatus: row.status,
        });
        return <Badge tone={status.tone}>{status.label}</Badge>;
      },
      header: "Current status",
    },
    {
      align: "right",
      cell: (row) =>
        row.isComplimentary ? (
          <Chip>Complimentary</Chip>
        ) : (
          amount(
            row.recurringPrice,
            row.currencyId,
            row.currencyCode,
            currencies,
          )
        ),
      header: "Recurring amount",
    },
    ...dates,
    {
      align: "right",
      cell: (row) => (
        <DetailLink
          label={`${row.planName} subscription of ${row.billingAccountDisplayName}`}
          subscriptionId={row.subscriptionId}
        />
      ),
      header: "Actions",
      hideHeader: true,
      mobileLabel: "",
    },
  ];
}

export function renewalDrillDownColumns(
  drillDown: RenewalsDrillDown,
  currencies: ReadonlyMap<string, SubscriptionAnalyticsCurrency>,
): TableColumn<SubscriptionAnalyticsRenewalRecord>[] {
  const columns: TableColumn<SubscriptionAnalyticsRenewalRecord>[] = [
    {
      cell: (row) => (
        <div>
          <OwnerCell
            name={row.billingAccountDisplayName}
            ownerType={row.billingAccountOwnerType}
            tenantName={row.tenantName}
          />
          <div className="text-caption text-fg-subtle">
            {`${row.planName} · `}
            <span className="font-mono" title={row.renewalId}>
              {shortId(row.renewalId)}
            </span>
          </div>
        </div>
      ),
      header: "Renewal",
    },
    {
      align: "right",
      cell: (row) =>
        amount(row.expectedPrice, row.currencyId, row.currencyCode, currencies),
      header: "Amount",
    },
    {
      cell: (row) => (
        <Badge tone={row.outcome === "Successful" ? "success" : "danger"}>
          {row.outcome}
        </Badge>
      ),
      header: "Outcome",
    },
    {
      cell: (row) => <DateCell value={row.targetPeriodStartUtc} />,
      header: "Scheduled",
    },
    {
      cell: (row) => (
        <time className="whitespace-nowrap" dateTime={row.completedAtUtc}>
          {formatUtcDateTime(row.completedAtUtc) ?? row.completedAtUtc}
        </time>
      ),
      header: "Processed",
    },
    {
      align: "right",
      cell: (row) => countFormat.format(row.attemptCount),
      header: "Attempts",
    },
  ];
  if (drillDown.outcome === "Failed") {
    columns.push({
      cell: (row) =>
        row.failureReason ??
        row.failureCode ?? <span className="text-fg-subtle">Not recorded</span>,
      header: "Failure reason",
    });
  }
  columns.push(
    {
      cell: (row) =>
        row.paymentReference ? (
          <span className="font-mono text-xs break-all">
            {row.paymentReference}
          </span>
        ) : (
          <span className="text-fg-subtle">—</span>
        ),
      header: "Payment reference",
    },
    {
      align: "right",
      cell: (row) => (
        <DetailLink
          label={`the subscription renewed by ${shortId(row.renewalId)}`}
          subscriptionId={row.subscriptionId}
        />
      ),
      header: "Actions",
      hideHeader: true,
      mobileLabel: "",
    },
  );
  return columns;
}

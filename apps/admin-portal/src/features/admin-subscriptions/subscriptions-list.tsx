"use client";

import Link from "next/link";
import { useId } from "react";
import { AdminPageHeader } from "@/components/integration-status";
import {
  Avatar,
  Button,
  Chip,
  IconTile,
  LandmarkIcon,
  PlusIcon,
  type TableColumn,
} from "@template/ui-core";
import {
  AdminFilterBar,
  AdminForbidden,
  AdminListCard,
  AdminListSearch,
  AdminUnavailableHint,
} from "@/components/admin-patterns";
import {
  UNAVAILABLE_FILTER_DESCRIPTION,
  formatUtcDate,
  optionsUnavailableText,
  readyOptions,
  type AdminListState,
  type AdminOptionsState,
} from "../admin-billing-shared/billing-model";
import {
  BillingListTable,
  BillingStatusBadge,
  FilterSelect,
  NotAvailable,
} from "../admin-billing-shared/billing-sections";
import {
  SUBSCRIPTION_SEARCH_UNAVAILABLE,
  autoRenewLabel,
  describeSubscriptionStatus,
  hasActiveSubscriptionFilters,
  ownerTypeFilterOptions,
  ownerTypeLabel,
  renewalFilterOptions,
  subscriptionStatusFilterOptions,
  type AdminSubscriptionFilters,
  type AdminSubscriptionRow,
} from "./subscriptions-model";

/*
 * Subscriptions list (reference `AdminSubscriptions*`). Presentation only:
 * the page owns URL filter state and the cursor-paged admin read ("Load
 * more" continues from the backend cursor; nothing is filtered locally).
 * The reference search box stays visible but disabled: the admin API has no
 * text search.
 */

export const SUBSCRIPTIONS_PAGE_TITLE = "Subscriptions";

export function SubscriptionsScreen({
  allocateHref,
  detailHref,
  filters,
  hasNextPage = false,
  loadingMore = false,
  loadMoreError,
  onFiltersChange,
  onLoadMore,
  onPageChange,
  onRetry,
  planOptions,
  state,
}: Readonly<{
  /** Allocation screen URL, once the route exists. */
  allocateHref?: string;
  detailHref?: (row: AdminSubscriptionRow) => string;
  filters: AdminSubscriptionFilters;
  hasNextPage?: boolean;
  loadingMore?: boolean;
  loadMoreError?: string;
  onFiltersChange?: (filters: AdminSubscriptionFilters) => void;
  /** Loads the next cursor page; replaces page numbers when supplied. */
  onLoadMore?: () => void;
  onPageChange?: (page: number) => void;
  onRetry?: () => void;
  /** Plans to filter by, from an admin plans read (inactive included). */
  planOptions?: AdminOptionsState;
  state: AdminListState<AdminSubscriptionRow>;
}>) {
  const id = useId();

  if (state.state === "forbidden") {
    return (
      <AdminForbidden
        permission={state.permission}
        requestDetails={state.requestDetails}
        resourceLabel="Subscriptions"
      />
    );
  }

  const change =
    onFiltersChange && state.state !== "unavailable"
      ? (patch: Partial<AdminSubscriptionFilters>) =>
          onFiltersChange({ ...filters, ...patch })
      : undefined;
  const filterReason = change ? undefined : UNAVAILABLE_FILTER_DESCRIPTION;
  const searchHintId = `${id}-search-hint`;
  const filtered = hasActiveSubscriptionFilters(filters);

  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
        actions={
          allocateHref ? (
            <Button asChild leadingIcon={<PlusIcon />}>
              <Link href={allocateHref}>Allocate subscription</Link>
            </Button>
          ) : null
        }
        description="Every billing account's subscription and its lifecycle."
        title={SUBSCRIPTIONS_PAGE_TITLE}
      />
      <AdminListCard
        hideTitle
        title="All subscriptions"
        toolbar={
          <div className="grid gap-2">
            <AdminFilterBar label="Subscription filters">
              <AdminListSearch
                describedBy={searchHintId}
                label="Search subscriptions"
                placeholder="Search owner, email or ID"
                value=""
              />
              <FilterSelect
                disabledReason={filterReason}
                id={`${id}-status`}
                label="Status"
                onChange={
                  change
                    ? (value) =>
                        change({
                          status:
                            subscriptionStatusFilterOptions.find(
                              (option) => option.value === value,
                            )?.value ?? "",
                        })
                    : undefined
                }
                options={subscriptionStatusFilterOptions}
                value={filters.status}
              />
              <FilterSelect
                disabledReason={
                  filterReason ?? optionsUnavailableText(planOptions, "Plans")
                }
                id={`${id}-plan`}
                label="Plan"
                onChange={change ? (plan) => change({ plan }) : undefined}
                options={readyOptions(planOptions)}
                value={filters.plan}
              />
              <FilterSelect
                disabledReason={filterReason}
                id={`${id}-owner`}
                label="Owner"
                onChange={
                  change
                    ? (value) =>
                        change({
                          ownerType:
                            value as AdminSubscriptionFilters["ownerType"],
                        })
                    : undefined
                }
                options={ownerTypeFilterOptions}
                value={filters.ownerType}
              />
              <FilterSelect
                disabledReason={filterReason}
                id={`${id}-renewal`}
                label="Renewal"
                onChange={
                  change
                    ? (value) =>
                        change({
                          renewal: value as AdminSubscriptionFilters["renewal"],
                        })
                    : undefined
                }
                options={renewalFilterOptions}
                value={filters.renewal}
              />
            </AdminFilterBar>
            <AdminUnavailableHint id={searchHintId}>
              {filterReason ?? SUBSCRIPTION_SEARCH_UNAVAILABLE}
            </AdminUnavailableHint>
          </div>
        }
      >
        <BillingListTable
          caption="Subscriptions"
          columns={subscriptionColumns(detailHref)}
          emptyDescription={filtered ? "Try clearing some filters." : undefined}
          emptyTitle={
            filtered
              ? "No subscriptions match these filters"
              : "No subscriptions yet"
          }
          keyField={(row) => row.id}
          loadingLabel="Loading subscriptions"
          onPageChange={onPageChange}
          onRetry={onRetry}
          paged={!onLoadMore}
          state={state}
        />
        {onLoadMore && state.state === "ready" && state.rows.length > 0 ? (
          <div className="border-border grid justify-items-center gap-2 border-t p-4">
            {loadMoreError ? (
              <p className="text-small text-danger" role="alert">
                {loadMoreError}
              </p>
            ) : null}
            <Button
              disabled={(!hasNextPage && !loadMoreError) || loadingMore}
              loading={loadingMore}
              onClick={onLoadMore}
              type="button"
              variant="secondary"
            >
              {loadMoreError
                ? "Retry loading more"
                : hasNextPage
                  ? "Load more subscriptions"
                  : "All subscriptions loaded"}
            </Button>
          </div>
        ) : null}
      </AdminListCard>
    </section>
  );
}

function DateCell({ value }: Readonly<{ value: string | null }>) {
  const text = formatUtcDate(value);
  return text && value ? (
    <time className="whitespace-nowrap" dateTime={value}>
      {text}
    </time>
  ) : (
    <NotAvailable />
  );
}

export function subscriptionColumns(
  detailHref?: (row: AdminSubscriptionRow) => string,
): TableColumn<AdminSubscriptionRow>[] {
  const columns: TableColumn<AdminSubscriptionRow>[] = [
    {
      cell: (row) => (
        <div className="flex min-w-[200px] items-center gap-3">
          {row.ownerType === "Stakeholder" ? (
            row.ownerDisplayName ? (
              <Avatar decorative name={row.ownerDisplayName} size="sm" />
            ) : null
          ) : (
            <IconTile className="rounded-full" size="sm">
              <LandmarkIcon size="sm" />
            </IconTile>
          )}
          <div className="min-w-0">
            {row.ownerDisplayName ? (
              <span className="text-fg font-medium break-words">
                {row.ownerDisplayName}
              </span>
            ) : (
              <NotAvailable label="Owner not available" />
            )}
            {row.ownerSecondary ? (
              <div className="text-caption text-fg-subtle truncate">
                {row.ownerSecondary}
              </div>
            ) : null}
          </div>
        </div>
      ),
      header: "Owner",
    },
    {
      cell: (row) => <Chip>{ownerTypeLabel(row.ownerType)}</Chip>,
      header: "Type",
    },
    {
      cell: (row) => row.tenantName ?? <NotAvailable />,
      header: "Tenant",
    },
    {
      cell: (row) => (
        <span className="text-fg font-semibold">{row.planName}</span>
      ),
      header: "Plan",
    },
    {
      cell: (row) => (
        <BillingStatusBadge status={describeSubscriptionStatus(row)} />
      ),
      header: "Status",
    },
    {
      cell: (row) => <DateCell value={row.currentPeriodEndUtc} />,
      header: "Period end",
    },
    {
      cell: (row) => <DateCell value={row.nextBillingAtUtc} />,
      header: "Next billing",
    },
    {
      cell: (row) => autoRenewLabel(row.autoRenew) ?? <NotAvailable />,
      header: "Auto-renew",
    },
  ];
  if (detailHref) {
    columns.push({
      align: "right",
      cell: (row) => (
        <Link
          className="text-brand-ink font-medium hover:underline focus-visible:underline"
          href={detailHref(row)}
        >
          View
          <span className="sr-only">
            {" "}
            {row.planName} subscription
            {row.ownerDisplayName ? ` for ${row.ownerDisplayName}` : ""}
          </span>
        </Link>
      ),
      header: "Actions",
      hideHeader: true,
      mobileLabel: "",
    });
  }
  return columns;
}

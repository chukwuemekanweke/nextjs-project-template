"use client";

import { useAdminSubscriptionPlans } from "@template/api-react/admin-subscription-plans";
import {
  useAdminSubscription,
  useAdminSubscriptionsList,
  useCancelAdminSubscriptionAtPeriodEnd,
  useCancelAdminSubscriptionImmediately,
  useRetryAdminSubscriptionFulfillment,
} from "@template/api-react/admin-subscriptions";
import { Alert } from "@template/ui-core";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { AdminOptionsState } from "../admin-billing-shared/billing-model";
import {
  SubscriptionDetailScreen,
  type SubscriptionActionHandler,
} from "./subscription-detail";
import {
  mapSubscriptionRow,
  subscriptionDetailState,
  subscriptionsListQuery,
  subscriptionsListState,
} from "./subscriptions-mappers";
import { SubscriptionsScreen } from "./subscriptions-list";
import {
  parseSubscriptionFilters,
  subscriptionFiltersToSearchParams,
  type AdminSubscriptionFilters,
} from "./subscriptions-model";

/*
 * Live subscription management (CAF-FE-015) on `api/v1/admin/subscriptions`.
 * Filters live in the URL and are sent to the backend; the list pages with
 * the backend cursor. Lifecycle actions need `subscriptions.manage` and a
 * fresh authenticator code each; the detail is re-read after the backend
 * responds. Allocation (CAF-FE-016) stays a separate demo page.
 */

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const detailHref = (id: string) => `/subscriptions/${encodeURIComponent(id)}`;

function usePlanOptions(): AdminOptionsState {
  const plans = useAdminSubscriptionPlans();
  if (plans.isPending) return { state: "loading" };
  if (!plans.data) {
    return { message: "Plans could not be loaded.", state: "error" };
  }
  return {
    options: plans.data.map((plan) => ({
      label: plan.isActive ? plan.name : `${plan.name} (inactive)`,
      value: plan.id,
    })),
    state: "ready",
  };
}

export function SubscriptionsLive() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = parseSubscriptionFilters(params);
  const list = useAdminSubscriptionsList(subscriptionsListQuery(filters));
  const planOptions = usePlanOptions();

  const rows = useMemo(() => {
    const seen = new Set<string>();
    return (list.data?.pages ?? [])
      .flatMap((page) => page.items)
      .filter((item) => {
        if (seen.has(item.subscriptionId)) return false;
        seen.add(item.subscriptionId);
        return true;
      })
      .map(mapSubscriptionRow);
  }, [list.data]);

  function navigate(next: AdminSubscriptionFilters) {
    const query = subscriptionFiltersToSearchParams(next).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  return (
    <SubscriptionsScreen
      allocateHref="/subscriptions/allocate"
      detailHref={(row) => detailHref(row.id)}
      filters={filters}
      hasNextPage={list.hasNextPage}
      loadMoreError={
        list.isFetchNextPageError
          ? "The next subscriptions could not be loaded."
          : undefined
      }
      loadingMore={list.isFetchingNextPage}
      onFiltersChange={navigate}
      onLoadMore={() => void list.fetchNextPage()}
      onRetry={() => void list.refetch()}
      planOptions={planOptions}
      state={subscriptionsListState({
        error: list.error,
        hasData: Boolean(list.data),
        isPending: list.isPending,
        rows,
      })}
    />
  );
}

export function SubscriptionDetailLive({
  subscriptionId,
}: Readonly<{ subscriptionId: string }>) {
  const validId = GUID.test(subscriptionId);
  const detail = useAdminSubscription(subscriptionId);
  const cancelNow = useCancelAdminSubscriptionImmediately();
  const cancelAtPeriodEnd = useCancelAdminSubscriptionAtPeriodEnd();
  const retry = useRetryAdminSubscriptionFulfillment();
  const [notice, setNotice] = useState<string | null>(null);
  const state = subscriptionDetailState(detail, validId);

  const onAction: SubscriptionActionHandler = async (action, stepUp) => {
    if (state.state !== "ready") return;
    setNotice(null);
    const variables = {
      reason: stepUp.reason ?? "",
      stepUpCode: stepUp.code,
      subscriptionId: state.record.id,
      tenantId: state.record.tenantId,
    };
    switch (action) {
      case "cancelNow":
        await cancelNow.mutateAsync(variables);
        setNotice(
          "Cancellation recorded. The subscription below shows its current state.",
        );
        return;
      case "cancelAtPeriodEnd":
        await cancelAtPeriodEnd.mutateAsync(variables);
        setNotice(
          "Cancellation at period end recorded. The subscription stays active until the period ends.",
        );
        return;
      case "retryFulfillment":
        await retry.mutateAsync(variables);
        // 202 Accepted: requested, not completed.
        setNotice(
          "Fulfillment retry requested. It runs in the background; reload to see the result.",
        );
        return;
    }
  };

  return (
    <SubscriptionDetailScreen
      backHref="/subscriptions"
      notice={
        notice ? (
          <Alert onDismiss={() => setNotice(null)} variant="success">
            {notice}
          </Alert>
        ) : null
      }
      onAction={state.state === "ready" ? onAction : undefined}
      onRetry={() => void detail.refetch()}
      state={state}
    />
  );
}

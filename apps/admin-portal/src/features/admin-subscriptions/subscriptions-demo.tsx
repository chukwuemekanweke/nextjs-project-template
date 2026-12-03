"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  DemoDataScope,
  SimulatedActionNotice,
} from "@/components/integration-status";
import type { AdminDetailState } from "@/components/admin-patterns";
import { demoListPage, parseDemoPage } from "../admin-demo-shared/demo-list";
import { AllocateScreen } from "./allocate-screen";
import type { AllocationIntent } from "./allocation-model";
import { SubscriptionDetailScreen } from "./subscription-detail";
import {
  allocationDemoDurationOptions,
  allocationDemoPlanOptions,
  allocationDemoTenantOptions,
  allocationDemoUserResults,
  filterDemoSubscriptions,
  subscriptionDetailDemoState,
  subscriptionsDemoPlanOptions,
} from "./subscriptions-demo-data";
import { SubscriptionsScreen } from "./subscriptions-list";
import {
  parseSubscriptionFilters,
  subscriptionActionCopy,
  subscriptionFiltersToSearchParams,
  type AdminSubscriptionDetail,
  type AdminSubscriptionFilters,
  type SubscriptionAction,
} from "./subscriptions-model";

/*
 * Published subscription pages on sample data (CAF-FE-015 subscriptions,
 * CAF-FE-016 allocation). Filters and the page live in the URL as the live
 * lists do; detail actions and allocation open their confirmations and, when
 * confirmed, change only this page's sample state and say so. Nothing is
 * sent to the backend, and sample ids never reach live routes.
 */

const LIST_DISCLOSURE = "Sample subscriptions — API integration pending";
const DETAIL_DISCLOSURE =
  "Sample subscription — actions are simulated and change nothing";
const detailHref = (id: string) => `/subscriptions/${encodeURIComponent(id)}`;

export function SubscriptionsDemo() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = parseSubscriptionFilters(params);
  const page = parseDemoPage(params.get("page"));
  const state = demoListPage(filterDemoSubscriptions(filters), page);

  function navigate(next: AdminSubscriptionFilters, nextPage = 1) {
    const search = subscriptionFiltersToSearchParams(next);
    if (nextPage > 1) search.set("page", String(nextPage));
    const query = search.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  return (
    <DemoDataScope disclosure={LIST_DISCLOSURE}>
      <SubscriptionsScreen
        allocateHref="/subscriptions/allocate"
        detailHref={(row) => detailHref(row.id)}
        filters={filters}
        onFiltersChange={(next) => navigate(next)}
        onPageChange={(next) => navigate(filters, next)}
        planOptions={{ options: subscriptionsDemoPlanOptions, state: "ready" }}
        state={state}
      />
    </DemoDataScope>
  );
}

function simulateAction(
  record: AdminSubscriptionDetail,
  action: SubscriptionAction,
): AdminSubscriptionDetail {
  switch (action) {
    case "retryFulfillment":
      return { ...record, fulfillmentStatus: "Fulfilled" };
    case "cancelAtPeriodEnd":
      return {
        ...record,
        autoRenew: false,
        cancelAtPeriodEnd: true,
        nextBillingAtUtc: null,
      };
    case "cancelNow":
      return {
        ...record,
        autoRenew: false,
        cancelAtPeriodEnd: false,
        lifecycleStatus: "Cancelled",
        nextBillingAtUtc: null,
      };
  }
}

export function SubscriptionDetailDemo({
  subscriptionId,
}: Readonly<{ subscriptionId: string }>) {
  const [state, setState] = useState<AdminDetailState<AdminSubscriptionDetail>>(
    () => subscriptionDetailDemoState(subscriptionId),
  );
  const [notice, setNotice] = useState<string | null>(null);

  function act(action: SubscriptionAction) {
    if (state.state !== "ready") return;
    const copy = subscriptionActionCopy(action, state.record);
    setState({ record: simulateAction(state.record, action), state: "ready" });
    setNotice(
      `Sample subscription updated for demonstration (${copy.label.toLowerCase()}). No real subscription was changed.`,
    );
  }

  return (
    <DemoDataScope disclosure={DETAIL_DISCLOSURE}>
      <SubscriptionDetailScreen
        backHref="/subscriptions"
        notice={
          notice ? (
            <SimulatedActionNotice onDismiss={() => setNotice(null)}>
              {notice}
            </SimulatedActionNotice>
          ) : null
        }
        onAction={state.state === "ready" ? act : undefined}
        state={state}
      />
    </DemoDataScope>
  );
}

export function AllocateDemo() {
  const [userResults, setUserResults] = useState<
    ReturnType<typeof allocationDemoUserResults> | undefined
  >(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  function allocate(intent: AllocationIntent) {
    const tenant = allocationDemoTenantOptions.find(
      (option) => option.value === intent.tenantId,
    );
    const plan = allocationDemoPlanOptions.find(
      (option) => option.value === intent.planId,
    );
    setNotice(
      `Sample allocation of ${plan?.label ?? "the plan"} to ${tenant?.label ?? "the tenant"} simulated for demonstration. No subscription was created.`,
    );
  }

  return (
    <DemoDataScope disclosure="Sample tenants and users — allocation is simulated">
      <AllocateScreen
        backHref="/subscriptions"
        durationOptions={{
          options: allocationDemoDurationOptions,
          state: "ready",
        }}
        notice={
          notice ? (
            <SimulatedActionNotice onDismiss={() => setNotice(null)}>
              {notice}
            </SimulatedActionNotice>
          ) : null
        }
        onAllocate={allocate}
        onUserSearch={(tenantId, query) =>
          setUserResults(allocationDemoUserResults(tenantId, query))
        }
        planOptions={{ options: allocationDemoPlanOptions, state: "ready" }}
        tenantOptions={{
          options: allocationDemoTenantOptions,
          state: "ready",
        }}
        userResults={
          userResults ? { options: userResults, state: "ready" } : undefined
        }
      />
    </DemoDataScope>
  );
}

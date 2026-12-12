"use client";

import {
  useSubscriptionAnalyticsPlans,
  useSubscriptionAnalyticsRenewals,
  useSubscriptionAnalyticsStatuses,
  useSubscriptionAnalyticsSummary,
  useSubscriptionAnalyticsTimeline,
} from "@template/api-react/admin-subscription-analytics";
import { useAdminSubscriptionPlans } from "@template/api-react/admin-subscription-plans";
import { useAdminTenants } from "@template/api-react/admin-tenants";
import { useCurrencies } from "@template/api-react/reference-data";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { SubscriptionAnalyticsDrillDown } from "./subscription-analytics-drilldown";
import { SubscriptionDrillDownDialog } from "./subscription-analytics-drilldown-dialog";
import {
  ANALYTICS_TENANT_OPTION_LIMIT,
  currencyDirectoryById,
  drillDownFilterLabels,
  mapCurrencyOptions,
  mapPlanOptions,
  mapSubscriptionAnalyticsState,
  mapTenantOptions,
} from "./subscription-analytics-mappers";
import type { SubscriptionAnalyticsFilters } from "./subscription-analytics-model";
import { SubscriptionAnalyticsScreen } from "./subscription-analytics-screen";
import {
  isValidSubscriptionAnalyticsRange,
  readSubscriptionAnalyticsFilters,
  selectedSubscriptionAnalyticsRange,
  serializeSubscriptionAnalyticsFilters,
  subscriptionAnalyticsQuery,
  subscriptionAnalyticsTimelineQuery,
} from "./subscription-analytics-url";

/**
 * Live subscription analytics (CAF-FE-017). Filters live in the URL and the
 * same validated query drives every report; figures come only from the
 * admin subscription analytics reads through the same-origin BFF. Filter
 * options come from the shared directories: plans, tenants (`tenants.read`)
 * and recognized currencies, whose decimal places set the display
 * precision of every amount (never a scale). A failed read shows its error state — there is no sample-data
 * fallback.
 */
export function SubscriptionAnalyticsLive() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = readSubscriptionAnalyticsFilters(searchParams);
  const range = selectedSubscriptionAnalyticsRange(filters);
  const query = subscriptionAnalyticsQuery(filters);

  const summary = useSubscriptionAnalyticsSummary(query);
  const timeline = useSubscriptionAnalyticsTimeline(
    subscriptionAnalyticsTimelineQuery(filters),
  );
  const renewals = useSubscriptionAnalyticsRenewals(query);
  const plans = useSubscriptionAnalyticsPlans(query);
  const statuses = useSubscriptionAnalyticsStatuses(query);
  // The figure whose records are open; `null` keeps the dialog's reads idle.
  const [drillDown, setDrillDown] =
    useState<SubscriptionAnalyticsDrillDown | null>(null);
  const planDirectory = useAdminSubscriptionPlans();
  const currencyDirectory = useCurrencies();
  const tenantDirectory = useAdminTenants({
    limit: ANALYTICS_TENANT_OPTION_LIMIT,
  });
  const tenants = {
    data: tenantDirectory.data?.pages[0]?.items,
    error: tenantDirectory.error,
    isPending: tenantDirectory.isPending,
  };

  function navigate(next: SubscriptionAnalyticsFilters) {
    // An invalid custom range is kept off the URL (and the API) until valid.
    if (
      next.range === "custom" &&
      !isValidSubscriptionAnalyticsRange(next.customRange)
    ) {
      return;
    }
    router.replace(
      `${pathname}?${serializeSubscriptionAnalyticsFilters(next)}`,
      { scroll: false },
    );
  }

  function retry() {
    for (const read of [
      summary,
      timeline,
      renewals,
      plans,
      statuses,
      planDirectory,
      currencyDirectory,
      tenantDirectory,
    ]) {
      if (read.isError) void read.refetch();
    }
  }

  const currencies = currencyDirectoryById(currencyDirectory.data);
  const currencyOptions = mapCurrencyOptions(
    currencyDirectory,
    summary,
    filters.currency,
  );
  const planOptions = mapPlanOptions(planDirectory, filters.plan);
  const tenantOptions = mapTenantOptions(tenants, filters.tenant);

  return (
    <>
      <SubscriptionAnalyticsScreen
        currencyOptions={currencyOptions}
        filters={filters}
        onFiltersChange={navigate}
        onRetry={retry}
        planOptions={planOptions}
        state={mapSubscriptionAnalyticsState(
          { plans, renewals, statuses, summary, timeline },
          filters,
          range,
          currencies,
          setDrillDown,
        )}
        tenantOptions={tenantOptions}
      />
      <SubscriptionDrillDownDialog
        currencies={currencies}
        drillDown={drillDown}
        filters={filters}
        labels={drillDownFilterLabels(filters, {
          currencies: currencyOptions,
          plans: planOptions,
          tenants: tenantOptions,
        })}
        onClose={() => setDrillDown(null)}
      />
    </>
  );
}

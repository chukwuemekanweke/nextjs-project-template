"use client";

import { useMemo, useState } from "react";
import { DemoDataScope } from "@/components/integration-status";
import {
  DEFAULT_SUBSCRIPTION_ANALYTICS_DEMO_FILTERS,
  subscriptionAnalyticsDemoCurrencyOptions,
  subscriptionAnalyticsDemoModel,
  subscriptionAnalyticsDemoOwnerOptions,
  subscriptionAnalyticsDemoPlanOptions,
} from "./subscription-analytics-demo-data";
import { SubscriptionAnalyticsScreen } from "./subscription-analytics-screen";

/**
 * Published subscription analytics on sample data (CAF-FE-017 replaces the
 * data source). Filters re-derive the sample model locally.
 */
export function SubscriptionAnalyticsDemo() {
  const [filters, setFilters] = useState(
    DEFAULT_SUBSCRIPTION_ANALYTICS_DEMO_FILTERS,
  );
  const model = useMemo(
    () => subscriptionAnalyticsDemoModel(filters),
    [filters],
  );
  return (
    <DemoDataScope disclosure="Sample revenue figures — not live subscriptions">
      <SubscriptionAnalyticsScreen
        currencyOptions={{
          options: subscriptionAnalyticsDemoCurrencyOptions,
          state: "ready",
        }}
        filters={filters}
        onFiltersChange={setFilters}
        ownerOptions={{
          options: subscriptionAnalyticsDemoOwnerOptions,
          state: "ready",
        }}
        planOptions={{
          options: subscriptionAnalyticsDemoPlanOptions,
          state: "ready",
        }}
        state={{ data: model, state: "ready" }}
      />
    </DemoDataScope>
  );
}

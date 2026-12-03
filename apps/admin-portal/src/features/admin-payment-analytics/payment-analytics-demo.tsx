"use client";

import { useMemo, useState } from "react";
import { DemoDataScope } from "@/components/integration-status";
import {
  DEFAULT_PAYMENT_ANALYTICS_DEMO_FILTERS,
  paymentAnalyticsDemoCurrencyOptions,
  paymentAnalyticsDemoModel,
  paymentAnalyticsDemoProviderOptions,
} from "./payment-analytics-demo-data";
import { PaymentAnalyticsScreen } from "./payment-analytics-screen";

/**
 * Published payment analytics on sample data (CAF-FE-013 replaces the data
 * source with the admin aggregate read). Filters re-derive the sample model
 * locally; nothing is requested from the backend. "View transactions" opens
 * the live Payments list, which is not the source of these figures.
 */
export function PaymentAnalyticsDemo() {
  const [filters, setFilters] = useState(
    DEFAULT_PAYMENT_ANALYTICS_DEMO_FILTERS,
  );
  const model = useMemo(() => paymentAnalyticsDemoModel(filters), [filters]);
  return (
    <DemoDataScope disclosure="Sample payment figures — not live transactions">
      <PaymentAnalyticsScreen
        currencyOptions={{
          options: paymentAnalyticsDemoCurrencyOptions,
          state: "ready",
        }}
        filters={filters}
        onFiltersChange={setFilters}
        providerOptions={{
          options: paymentAnalyticsDemoProviderOptions,
          state: "ready",
        }}
        state={{ data: model, state: "ready" }}
        transactionsHref="/payments"
      />
    </DemoDataScope>
  );
}

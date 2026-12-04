"use client";

import {
  usePaymentAnalyticsIntents,
  usePaymentAnalyticsProviders,
  usePaymentAnalyticsStatuses,
  usePaymentAnalyticsSummary,
  usePaymentAnalyticsTimeline,
} from "@template/api-react/admin-payment-analytics";
import { useAdminPaymentProviders } from "@template/api-react/admin-payments";
import type { AdminOptionsState } from "@/components/admin-patterns";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  mapCurrencyOptions,
  mapPaymentAnalyticsState,
} from "./payment-analytics-mappers";
import type {
  PaymentAnalyticsFilters,
  PaymentInterval,
} from "./payment-analytics-model";
import { PaymentAnalyticsScreen } from "./payment-analytics-screen";
import {
  isValidAnalyticsRange,
  paymentAnalyticsQuery,
  readPaymentAnalyticsFilters,
  selectedPaymentAnalyticsRange,
  serializePaymentAnalyticsFilters,
} from "./payment-analytics-url";

const BACKEND_INTERVAL = {
  day: "Day",
  month: "Month",
  week: "Week",
  year: "Year",
} as const satisfies Record<PaymentInterval, string>;

/**
 * Live payment analytics (CAF-FE-013). Filters live in the URL; every figure
 * comes from the admin payment analytics reads through the same-origin BFF.
 * A failed read shows its error state — there is no sample-data fallback.
 */
export function PaymentAnalyticsLive() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = readPaymentAnalyticsFilters(searchParams);
  const range = selectedPaymentAnalyticsRange(filters);
  const query = paymentAnalyticsQuery(filters);
  const unfilteredCurrency = { ...query, currencyId: undefined };

  const summary = usePaymentAnalyticsSummary(query);
  const currencies = usePaymentAnalyticsSummary(unfilteredCurrency);
  const timeline = usePaymentAnalyticsTimeline({
    ...query,
    interval: BACKEND_INTERVAL[filters.interval],
  });
  const statuses = usePaymentAnalyticsStatuses(query);
  const providers = usePaymentAnalyticsProviders(query);
  const intents = usePaymentAnalyticsIntents(query);
  const providerDirectory = useAdminPaymentProviders();

  const providerOptions: AdminOptionsState = providerDirectory.isPending
    ? { state: "loading" }
    : providerDirectory.isError
      ? { message: "Provider options could not be loaded.", state: "error" }
      : {
          options: providerDirectory.data.map((provider) => ({
            label: provider.providerName,
            value: provider.id,
          })),
          state: "ready",
        };

  function navigate(next: PaymentAnalyticsFilters) {
    // An invalid custom range is kept off the URL (and the API) until valid.
    if (next.range === "custom" && !isValidAnalyticsRange(next.customRange)) {
      return;
    }
    router.replace(`${pathname}?${serializePaymentAnalyticsFilters(next)}`, {
      scroll: false,
    });
  }

  function retry() {
    for (const read of [summary, currencies, timeline, statuses, providers]) {
      if (read.isError) void read.refetch();
    }
    if (intents.isError) void intents.refetch();
  }

  return (
    <PaymentAnalyticsScreen
      currencyOptions={mapCurrencyOptions(currencies, filters.currency)}
      filters={filters}
      onFiltersChange={navigate}
      onRetry={retry}
      onSelectPeriod={(href) => router.push(href)}
      providerOptions={providerOptions}
      state={mapPaymentAnalyticsState(
        { currencies, intents, providers, statuses, summary, timeline },
        filters,
        range,
      )}
    />
  );
}

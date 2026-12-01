"use client";

import {
  useRegistrationAnalytics,
  useRegisteredUsers,
} from "@template/api-react/admin-registration-analytics";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  isValidUtcDateRange,
  parseAdminRangePreset,
  resolveUtcRange,
  type UtcDateRange,
} from "@/components/admin-patterns";
import {
  parseRegistrationGranularity,
  type RegistrationAnalyticsFilters,
} from "./registration-analytics-model";
import {
  mapRegisteredUsers,
  mapRegistrationMetrics,
  mapRegistrationTrend,
} from "./registration-analytics-mappers";
import { RegistrationAnalyticsScreen } from "./registration-analytics-screen";

const PAGE_SIZE = 20;
const intervalByGranularity = {
  day: "Day",
  month: "Month",
  week: "Week",
  year: "Year",
} as const;

export function RegistrationAnalyticsLive() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = readFilters(searchParams);
  const page = positiveInteger(searchParams.get("page")) ?? 1;
  const reportingRange = selectedReportingRange(filters);
  const userRange = filters.selectedPeriod ?? reportingRange;

  const analytics = useRegistrationAnalytics({
    from: reportingRange.start,
    interval: intervalByGranularity[filters.granularity],
    to: reportingRange.end,
  });
  const users = useRegisteredUsers({
    from: userRange.start,
    page,
    pageSize: PAGE_SIZE,
    to: userRange.end,
  });
  const chart = mapRegistrationTrend(
    analytics.data,
    analytics.isPending,
    analytics.error,
  );

  function navigate(next: RegistrationAnalyticsFilters, nextPage = 1) {
    const params = new URLSearchParams();
    params.set("range", next.range);
    params.set("interval", next.granularity);
    if (next.range === "custom") {
      params.set("from", next.customRange.start);
      params.set("to", next.customRange.end);
    }
    if (next.selectedPeriod) {
      params.set("selectedFrom", next.selectedPeriod.start);
      params.set("selectedTo", next.selectedPeriod.end);
    }
    if (nextPage > 1) params.set("page", String(nextPage));
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <RegistrationAnalyticsScreen
      filters={filters}
      model={{
        metrics: mapRegistrationMetrics(
          analytics.data,
          analytics.isPending,
          analytics.error,
        ),
        periods: chart.periods,
        reportingRange: analytics.data
          ? { end: analytics.data.to, start: analytics.data.from }
          : reportingRange,
        trend: chart.trend,
        users: mapRegisteredUsers(users.data, users.isPending, users.error),
      }}
      onFiltersChange={navigate}
      onPageChange={(nextPage) => navigate(filters, nextPage)}
      supportsSearch={false}
    />
  );
}

function readFilters(
  params: Readonly<{ get(name: string): string | null }>,
): RegistrationAnalyticsFilters {
  const requestedRange = params.get("range");
  const customRange = {
    end: params.get("to") ?? "",
    start: params.get("from") ?? "",
  };
  const range =
    requestedRange === "custom" && isValidUtcDateRange(customRange)
      ? "custom"
      : (parseAdminRangePreset(requestedRange) ?? "30d");
  const fallback = resolveUtcRange("30d", new Date());
  const selectedPeriod = validSelectedPeriod(
    params,
    selectedReportingRange({ customRange, range }),
  );
  return {
    customRange: isValidUtcDateRange(customRange) ? customRange : fallback,
    granularity:
      parseRegistrationGranularity(params.get("interval") ?? "") ?? "day",
    query: "",
    range,
    selectedPeriod,
  };
}

function selectedReportingRange(
  filters: Pick<RegistrationAnalyticsFilters, "customRange" | "range">,
): UtcDateRange {
  return filters.range === "custom"
    ? filters.customRange
    : resolveUtcRange(filters.range, new Date());
}

function validSelectedPeriod(
  params: Readonly<{ get(name: string): string | null }>,
  reportingRange: UtcDateRange,
): UtcDateRange | null {
  const candidate = {
    end: params.get("selectedTo") ?? "",
    start: params.get("selectedFrom") ?? "",
  };
  return isValidUtcDateRange(candidate) &&
    candidate.start >= reportingRange.start &&
    candidate.end <= reportingRange.end
    ? candidate
    : null;
}

function positiveInteger(value: string | null): number | null {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

"use client";

import {
  useActiveUserAnalytics,
  useActiveUsers,
} from "@template/api-react/admin-active-user-analytics";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  mapActiveUserMetrics,
  mapActiveUsers,
  mapActiveUserTrend,
} from "./active-user-analytics-mappers";
import { ActiveUserAnalyticsScreen } from "./active-user-analytics-screen";
import {
  readActiveUserUrlState,
  selectedActiveUserRange,
  serializeActiveUserUrlState,
} from "./active-user-analytics-url";
import type { ActiveUserAnalyticsFilters } from "./active-user-analytics-model";

const PAGE_SIZE = 20;

export function ActiveUserAnalyticsLive() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { filters, page } = readActiveUserUrlState(searchParams);
  const reportingRange = selectedActiveUserRange(filters);
  const selectedDate = filters.selectedDate ?? reportingRange.end;
  const analytics = useActiveUserAnalytics({
    from: reportingRange.start,
    to: reportingRange.end,
  });
  const users = useActiveUsers({
    date: selectedDate,
    page,
    pageSize: PAGE_SIZE,
  });
  const chart = mapActiveUserTrend(
    analytics.data,
    analytics.isPending,
    analytics.error,
  );

  function navigate(next: ActiveUserAnalyticsFilters, nextPage = 1) {
    const query = serializeActiveUserUrlState(next, nextPage);
    router.replace(`${pathname}?${query}`, { scroll: false });
  }

  return (
    <ActiveUserAnalyticsScreen
      filters={filters}
      model={{
        days: chart.days,
        listDate: selectedDate,
        metrics: mapActiveUserMetrics(
          analytics.data,
          analytics.isPending,
          analytics.error,
        ),
        reportingRange: analytics.data
          ? { end: analytics.data.to, start: analytics.data.from }
          : reportingRange,
        trend: chart.trend,
        users: mapActiveUsers(users.data, users.isPending, users.error),
      }}
      onFiltersChange={navigate}
      onPageChange={(nextPage) => navigate(filters, nextPage)}
    />
  );
}

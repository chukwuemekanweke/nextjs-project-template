"use client";

import {
  useActiveUserAnalytics,
  useActiveUsers,
} from "@template/api-react/admin-active-user-analytics";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { useCursorNavigation } from "@template/ui-core";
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
  const { cursor, filters } = readActiveUserUrlState(searchParams);
  const reportingRange = selectedActiveUserRange(filters);
  const selectedDate = filters.selectedDate ?? reportingRange.end;
  const analytics = useActiveUserAnalytics({
    from: reportingRange.start,
    to: reportingRange.end,
  });
  const users = useActiveUsers({
    date: selectedDate,
    cursor,
    limit: PAGE_SIZE,
  });
  const chart = mapActiveUserTrend(
    analytics.data,
    analytics.isPending,
    analytics.error,
  );

  const navigate = useCallback(
    (next: ActiveUserAnalyticsFilters, nextCursor?: string) => {
      const query = serializeActiveUserUrlState(next, nextCursor);
      router.push(`${pathname}?${query}`, { scroll: false });
    },
    [pathname, router],
  );
  const cursorNavigation = useCursorNavigation({
    cursor,
    onCursorChange: (nextCursor) => navigate(filters, nextCursor),
    resetKey: JSON.stringify({ filters, selectedDate }),
  });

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
        users: mapActiveUsers(
          users.data,
          users.isPending,
          users.error,
          Boolean(cursor),
        ),
      }}
      onFiltersChange={navigate}
      onFirstPage={cursor ? () => navigate(filters) : undefined}
      onNext={() => cursorNavigation.next(users.data?.nextCursor)}
      onPrevious={cursorNavigation.previous}
    />
  );
}

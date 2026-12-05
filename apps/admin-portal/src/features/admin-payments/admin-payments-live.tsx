"use client";

import { isApiError } from "@template/api-client";
import type { AdminPaymentsListQuery } from "@template/api-client/admin-payments";
import {
  isUuid,
  useAdminPaymentDetail,
  useAdminPaymentProviders,
  useAdminPaymentsList,
} from "@template/api-react/admin-payments";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  forbiddenRequestDetails,
  isValidUtcDateRange,
  readErrorMessage,
  resolveUtcRange,
  type UtcDateRange,
} from "@/components/admin-patterns";
import {
  mapAdminPaymentDetail,
  mapAdminPaymentRow,
} from "./admin-payments-mappers";
import { PaymentDetailScreen } from "./payment-detail";
import { PaymentsScreen } from "./payments-list";
import {
  parsePaymentFilters,
  paymentFiltersToSearchParams,
  type AdminPaymentFilters,
} from "./payments-model";

const nextUtcDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString();

export function resolvePaymentUtcRange(
  filters: AdminPaymentFilters,
  now = new Date(),
): UtcDateRange {
  if (
    filters.range === "custom" &&
    isValidUtcDateRange({ start: filters.from, end: filters.to })
  ) {
    return { start: filters.from, end: filters.to };
  }
  return resolveUtcRange(
    filters.range === "custom" ? "30d" : filters.range,
    now,
  );
}

export function safePaymentsReturnTo(value: string | null): string {
  if (!value) return "/payments";
  try {
    const parsed = new URL(value, "https://admin.invalid");
    return parsed.origin === "https://admin.invalid" &&
      parsed.pathname === "/payments"
      ? `${parsed.pathname}${parsed.search}`
      : "/payments";
  } catch {
    return "/payments";
  }
}

const errorState = (error: unknown) =>
  isApiError(error) && error.kind === "forbidden"
    ? {
        permission: "payments.read",
        requestDetails: forbiddenRequestDetails(error),
        state: "forbidden" as const,
      }
    : {
        message: readErrorMessage(error, "Payments could not be loaded."),
        state: "error" as const,
      };

export function AdminPaymentsLive() {
  const params = useSearchParams();
  const parsed = parsePaymentFilters(params);
  return <AdminPaymentsContent initialFilters={parsed} key={parsed.query} />;
}

function AdminPaymentsContent({
  initialFilters,
}: {
  initialFilters: AdminPaymentFilters;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [draftQuery, setDraftQuery] = useState(initialFilters.query);

  const navigate = useCallback(
    (filters: AdminPaymentFilters) => {
      const query = paymentFiltersToSearchParams(filters).toString();
      router.replace(`${pathname}${query ? `?${query}` : ""}`);
    },
    [pathname, router],
  );

  useEffect(() => {
    if (draftQuery === initialFilters.query) return;
    const timeout = window.setTimeout(
      () => navigate({ ...initialFilters, query: draftQuery }),
      400,
    );
    return () => window.clearTimeout(timeout);
  }, [draftQuery, initialFilters, navigate]);

  const filters = { ...initialFilters, query: draftQuery };
  const range = resolvePaymentUtcRange(filters);
  const search = filters.query.trim();
  const query: AdminPaymentsListQuery = {
    createdFromUtc: `${range.start}T00:00:00Z`,
    createdToUtc: nextUtcDay(range.end),
    currencyId: filters.currency || undefined,
    limit: 20,
    paymentIntent: filters.intent || undefined,
    paymentProviderId: filters.provider || undefined,
    paymentStatus: filters.status || undefined,
    search: search.length >= 2 ? search : undefined,
  };
  const list = useAdminPaymentsList(query);
  const providers = useAdminPaymentProviders();
  const records = useMemo(
    () => list.data?.pages.flatMap((page) => page.items) ?? [],
    [list.data],
  );
  const rows = useMemo(() => {
    const seen = new Set<string>();
    return records
      .filter((record) => {
        if (seen.has(record.transactionId)) return false;
        seen.add(record.transactionId);
        return true;
      })
      .map(mapAdminPaymentRow);
  }, [records]);
  const state =
    search.length === 1
      ? ({
          message: "Search must contain at least 2 characters.",
          state: "error",
        } as const)
      : list.isPending
        ? ({ state: "loading" } as const)
        : list.isError && !list.data
          ? errorState(list.error)
          : ({
              page: 1,
              pageSize: rows.length || 20,
              rows,
              state: "ready",
              totalPages: 1,
            } as const);
  const providerOptions = providers.isPending
    ? ({ state: "loading" } as const)
    : providers.isError
      ? ({
          message: "Provider options could not be loaded.",
          state: "error",
        } as const)
      : ({
          options: providers.data.map((provider) => ({
            label: provider.providerName,
            value: provider.id,
          })),
          state: "ready",
        } as const);
  const currencyMap = new Map<string, string>();
  for (const record of records) {
    currencyMap.set(record.currencyId, record.currencyCode);
  }
  if (filters.currency && !currencyMap.has(filters.currency)) {
    currencyMap.set(
      filters.currency,
      `Selected currency (${filters.currency})`,
    );
  }
  const currencyOptions = {
    options: [...currencyMap].map(([value, label]) => ({ label, value })),
    state: "ready" as const,
  };
  const listHref = `${pathname}${params.size ? `?${params}` : ""}`;

  return (
    <PaymentsScreen
      currencyOptions={currencyOptions}
      detailHref={(row) =>
        `/payments/${encodeURIComponent(row.id)}?returnTo=${encodeURIComponent(listHref)}`
      }
      filters={filters}
      hasNextPage={list.hasNextPage}
      loadingMore={list.isFetchingNextPage}
      loadMoreError={
        list.isFetchNextPageError
          ? "The next payment page could not be loaded."
          : undefined
      }
      onFiltersChange={(next) => {
        if (next.query !== filters.query) {
          setDraftQuery(next.query);
          return;
        }
        if (next.range === "custom" && (!next.from || !next.to)) {
          navigate({ ...next, from: range.start, to: range.end });
          return;
        }
        navigate(next);
      }}
      onLoadMore={() => void list.fetchNextPage()}
      onRetry={() => void list.refetch()}
      providerOptions={providerOptions}
      state={state}
    />
  );
}

export function AdminPaymentDetailLive({ paymentId }: { paymentId: string }) {
  const params = useSearchParams();
  const query = useAdminPaymentDetail(paymentId, { webhookHistoryLimit: 20 });
  const state = !isUuid(paymentId)
    ? ({ state: "notFound" } as const)
    : query.isPending
      ? ({ state: "loading" } as const)
      : query.isError
        ? isApiError(query.error) && query.error.kind === "not-found"
          ? ({ state: "notFound" } as const)
          : errorState(query.error)
        : ({
            record: mapAdminPaymentDetail(query.data),
            state: "ready",
          } as const);
  return (
    <PaymentDetailScreen
      backHref={safePaymentsReturnTo(params.get("returnTo"))}
      onRetry={() => void query.refetch()}
      state={state}
    />
  );
}

"use client";
import { isApiError } from "@template/api-client";
import {
  useAdminKycDetail,
  useAdminKycList,
  useAdminKycSummary,
} from "@template/api-react/admin-kyc";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  countMetric,
  forbiddenRequestDetails,
  parseAdminRangePreset,
  readErrorMessage,
  resolveUtcRange,
} from "@/components/admin-patterns";
import { AdminKycDetailScreen } from "./kyc-detail";
import { AdminKycScreen } from "./kyc-list";
import { mapAdminKycDetail, mapAdminKycListItem } from "./admin-kyc-mappers";
import {
  DEFAULT_ADMIN_KYC_FILTERS,
  parseAdminKycStatus,
  type AdminKycFilters,
} from "./kyc-model";

const errorState = (error: unknown) =>
  isApiError(error) && error.kind === "forbidden"
    ? {
        permission: "kyc.read",
        requestDetails: forbiddenRequestDetails(error),
        state: "forbidden" as const,
      }
    : {
        message: readErrorMessage(error, "KYC data could not be loaded."),
        state: "error" as const,
      };
const backendStatus = (status: AdminKycFilters["status"]) =>
  status === "any"
    ? undefined
    : ((
        { inProgress: "InProgress", notStarted: "NotStarted" } as Record<
          string,
          string
        >
      )[status] ?? `${status[0]?.toUpperCase()}${status.slice(1)}`);
const nextUtcDay = (date: string) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString();

export function AdminKycLive() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters: AdminKycFilters = {
    ...DEFAULT_ADMIN_KYC_FILTERS,
    query: params.get("q") ?? "",
    range: parseAdminRangePreset(params.get("range")) ?? "30d",
    status: params.get("status")
      ? parseAdminKycStatus(params.get("status"))
      : "any",
  };
  const range = resolveUtcRange(filters.range, new Date());
  const cursor = params.get("cursor") ?? undefined;
  const list = useAdminKycList({
    cursor,
    limit: 20,
    search: filters.query.trim() || undefined,
    startedFromUtc: `${range.start}T00:00:00Z`,
    startedToUtc: nextUtcDay(range.end),
    status: backendStatus(filters.status),
  });
  const summary = useAdminKycSummary({});
  const verifications = list.isPending
    ? { state: "loading" as const }
    : list.isError
      ? errorState(list.error)
      : {
          page: cursor ? 2 : 1,
          pageSize: 20,
          rows: list.data.items.map(mapAdminKycListItem),
          state: "ready" as const,
          totalPages: cursor
            ? list.data.nextCursor
              ? 3
              : 2
            : list.data.nextCursor
              ? 2
              : 1,
        };
  const metric = summary.isPending
    ? { state: "loading" as const }
    : summary.isError
      ? { message: "Summary could not be loaded.", state: "error" as const }
      : !summary.data
        ? ({ message: "Summary could not be loaded.", state: "error" } as const)
        : null;
  const counts = metric
    ? {
        pending: metric,
        inProgress: metric,
        verified: metric,
        rejectedOrFailed: metric,
      }
    : {
        pending: countMetric(summary.data!.pendingCount),
        inProgress: countMetric(summary.data!.inProgressCount),
        verified: {
          reason: "The verified count is not available yet.",
          state: "unavailable" as const,
        },
        rejectedOrFailed: countMetric(summary.data!.rejectedLastSevenDaysCount),
      };
  const navigate = (next: AdminKycFilters, nextCursor?: string) => {
    const p = new URLSearchParams();
    if (next.query.trim()) p.set("q", next.query.trim());
    if (next.status !== "any") p.set("status", next.status);
    if (next.range !== "30d") p.set("range", next.range);
    if (nextCursor) p.set("cursor", nextCursor);
    router.replace(`${pathname}${p.size ? `?${p}` : ""}`);
  };
  return (
    <AdminKycScreen
      filters={filters}
      getVerificationHref={(id) => `/kyc/${encodeURIComponent(id)}`}
      model={{ counts, verifications }}
      onFiltersChange={(next) => navigate(next)}
      onPageChange={(page) =>
        navigate(
          filters,
          page > 1 ? (list.data?.nextCursor ?? cursor) : undefined,
        )
      }
      onReload={() => void Promise.all([list.refetch(), summary.refetch()])}
    />
  );
}

export function AdminKycDetailLive({
  verificationId,
}: {
  verificationId: string;
}) {
  const query = useAdminKycDetail(verificationId);
  const model = query.isPending
    ? { state: "loading" as const }
    : query.isError
      ? isApiError(query.error) && query.error.kind === "not-found"
        ? { state: "notFound" as const }
        : errorState(query.error)
      : { record: mapAdminKycDetail(query.data), state: "ready" as const };
  return (
    <AdminKycDetailScreen
      listHref="/kyc"
      model={model}
      onReload={() => void query.refetch()}
    />
  );
}

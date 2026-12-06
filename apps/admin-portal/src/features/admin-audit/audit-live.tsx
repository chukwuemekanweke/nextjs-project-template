"use client";

import { isApiError } from "@template/api-client";
import { useAdminAuditLogs } from "@template/api-react/admin-audit-logs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  forbiddenRequestDetails,
  readErrorMessage,
  supportReference,
} from "@/components/admin-patterns";
import { AuditEventDialog } from "./audit-event-dialog";
import { mapAuditRecord } from "./audit-mappers";
import {
  auditUrlSearchParams,
  buildAuditQuery,
  parseAuditFilters,
  parseAuditPage,
  resolveAuditRange,
  type AuditFilters,
  type AuditModel,
} from "./audit-model";
import { AuditScreen } from "./audit-screen";

/*
 * Live administrative audit history (CAF-FE-022) on
 * `api/v1/admin/audit-logs` through the same-origin BFF. Filters and the
 * page live in the URL and are applied by the backend; search is debounced;
 * a filter change returns to page 1. Invalid filters are reported and not
 * sent. A failed read shows its error (403 as access denied), never sample
 * data or an empty list. Export stays unavailable (FE-EXPORT-01).
 */

const SEARCH_DEBOUNCE_MS = 400;

export const AUDIT_EXPORT_UNAVAILABLE =
  "Export is not available yet. It is planned as a separate, asynchronous feature.";

export function auditErrorState(
  error: unknown,
): Exclude<AuditModel, { state: "ready" | "loading" | "unavailable" }> {
  if (isApiError(error) && error.kind === "forbidden") {
    return {
      permission: "audit.read",
      requestDetails: forbiddenRequestDetails(error),
      state: "forbidden",
    };
  }
  if (isApiError(error) && error.status === 400) {
    const details = Object.values(error.validationErrors).flat().join(" ");
    return {
      message:
        `The audit filters were rejected. ${details}`.trim() +
        supportReference(error),
      state: "error",
    };
  }
  return {
    message: readErrorMessage(error, "Audit history could not be loaded."),
    state: "error",
  };
}

export function AuditLive({ now }: Readonly<{ now?: Date }> = {}) {
  const params = useSearchParams();
  const filters = parseAuditFilters(params);
  return (
    <AuditContent
      key={filters.query}
      now={now}
      page={parseAuditPage(params)}
      urlFilters={filters}
    />
  );
}

function AuditContent({
  now,
  page,
  urlFilters,
}: Readonly<{ now?: Date; page: number; urlFilters: AuditFilters }>) {
  const router = useRouter();
  const pathname = usePathname();
  const [draftQuery, setDraftQuery] = useState(urlFilters.query);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const today = now ?? new Date();

  const navigate = useCallback(
    (next: AuditFilters, nextPage = 1) => {
      const query = auditUrlSearchParams(next, nextPage).toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router],
  );

  useEffect(() => {
    if (draftQuery === urlFilters.query) return;
    const timeout = window.setTimeout(
      () => navigate({ ...urlFilters, query: draftQuery }),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [draftQuery, navigate, urlFilters]);

  const plan = buildAuditQuery(urlFilters, page, today);
  const valid = Object.keys(plan.errors).length === 0;
  const list = useAdminAuditLogs(plan.query, { enabled: valid });
  const rows = useMemo(
    () => list.data?.items.map(mapAuditRecord) ?? [],
    [list.data],
  );

  let model: AuditModel;
  if (!valid) {
    model = {
      reason: "Fix the filters above to load audit records.",
      state: "unavailable",
    };
  } else if (list.isError) {
    model = auditErrorState(list.error);
  } else if (list.isPending) {
    model = { state: "loading" };
  } else {
    const { pageSize, totalCount } = list.data;
    model = {
      page: list.data.page,
      pageSize,
      rows,
      state: "ready",
      totalItems: totalCount,
      totalPages: pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0,
    };
  }

  return (
    <>
      <AuditScreen
        errors={plan.errors}
        exportAction={{
          reason: AUDIT_EXPORT_UNAVAILABLE,
          state: "unavailable",
        }}
        fetching={valid && list.isFetching && !list.isPending}
        filters={{ ...urlFilters, query: draftQuery }}
        model={model}
        onAction={(action) => {
          if (action.type === "viewDetails") setSelectedId(action.eventId);
        }}
        onFiltersChange={(next) => {
          const others = (filters: AuditFilters) =>
            auditUrlSearchParams({ ...filters, query: "" }).toString();
          if (others(next) === others(urlFilters)) {
            // Typing in search: debounced above.
            setDraftQuery(next.query);
            return;
          }
          // Any other change applies at once, with the current search.
          navigate(next);
        }}
        onPageChange={(nextPage) => navigate(urlFilters, nextPage)}
        onRetry={() => void list.refetch()}
        range={resolveAuditRange(urlFilters, today) ?? undefined}
      />
      <AuditEventDialog
        event={
          model.state === "ready"
            ? (rows.find((row) => row.id === selectedId) ?? null)
            : null
        }
        onClose={() => setSelectedId(null)}
        onFilter={(patch) => navigate({ ...urlFilters, ...patch })}
      />
    </>
  );
}

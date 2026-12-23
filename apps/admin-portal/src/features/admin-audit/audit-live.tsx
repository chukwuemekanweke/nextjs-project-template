"use client";

import { isApiError } from "@template/api-client";
import {
  useAdminAuditLogs,
  useRequestAdminAuditExport,
} from "@template/api-react/admin-audit-logs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  ExportRequestDialog,
  useCursorNavigation,
} from "@template/ui-core";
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
  parseAuditCursor,
  resolveAuditRange,
  type AuditFilters,
  type AuditModel,
} from "./audit-model";
import { AuditScreen } from "./audit-screen";

/*
 * Live administrative audit history (CAF-FE-022) on
 * `api/v1/admin/audit-logs` through the same-origin BFF. Filters and the
 * cursor live in the URL and are applied by the backend; search is debounced;
 * a filter change returns to the first request. Invalid filters are reported and not
 * sent. A failed read shows its error (403 as access denied), never sample
 * data or an empty list. Export requests are asynchronous and email-delivered.
 */

const SEARCH_DEBOUNCE_MS = 400;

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
      cursor={parseAuditCursor(params)}
      urlFilters={filters}
    />
  );
}

function AuditContent({
  now,
  cursor,
  urlFilters,
}: Readonly<{ now?: Date; cursor?: string; urlFilters: AuditFilters }>) {
  const router = useRouter();
  const pathname = usePathname();
  const [draftQuery, setDraftQuery] = useState(urlFilters.query);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exportKey, setExportKey] = useState<string | null>(null);
  const today = now ?? new Date();

  const navigate = useCallback(
    (next: AuditFilters, nextCursor?: string, push = false) => {
      const query = auditUrlSearchParams(next, nextCursor).toString();
      const href = query ? `${pathname}?${query}` : pathname;
      router[push ? "push" : "replace"](href, {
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

  const cursorNavigation = useCursorNavigation({
    cursor,
    onCursorChange: (nextCursor) => navigate(urlFilters, nextCursor, true),
    resetKey: JSON.stringify(urlFilters),
  });
  const plan = buildAuditQuery(urlFilters, cursor, today);
  const valid = Object.keys(plan.errors).length === 0;
  const list = useAdminAuditLogs(plan.query, { enabled: valid });
  const exportRequest = useRequestAdminAuditExport();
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
    model = {
      hasNextPage: list.data.nextCursor !== null,
      hasPreviousPage: Boolean(cursor),
      pagination: "cursor",
      rows,
      state: "ready",
    };
  }

  return (
    <>
      <AuditScreen
        errors={plan.errors}
        exportAction={
          valid
            ? { pending: exportRequest.isPending, state: "available" }
            : {
                reason: "Fix the filters before requesting an export.",
                state: "unavailable",
              }
        }
        fetching={valid && list.isFetching && !list.isPending}
        filters={{ ...urlFilters, query: draftQuery }}
        model={model}
        notice={
          exportNotice ? (
            <Alert onDismiss={() => setExportNotice(null)} variant="success">
              {exportNotice}
            </Alert>
          ) : null
        }
        onAction={(action) => {
          if (action.type === "viewDetails") setSelectedId(action.eventId);
          if (action.type === "exportCsv" && valid) {
            setExportError(null);
            setExportKey(null);
            setExportOpen(true);
          }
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
        onFirstPage={
          cursor ? () => navigate(urlFilters, undefined, true) : undefined
        }
        onNext={() => cursorNavigation.next(list.data?.nextCursor)}
        onPrevious={cursorNavigation.previous}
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
      <ExportRequestDialog
        error={exportError}
        onCancel={() => {
          if (!exportRequest.isPending) setExportOpen(false);
        }}
        onConfirm={() => {
          if (exportRequest.isPending) return;
          const idempotencyKey = exportKey ?? crypto.randomUUID();
          setExportKey(idempotencyKey);
          setExportError(null);
          const { cursor: _cursor, limit: _limit, ...request } = plan.query;
          void _cursor;
          void _limit;
          void exportRequest
            .mutateAsync({ idempotencyKey, request })
            .then((accepted) => {
              setExportOpen(false);
              setExportKey(null);
              setExportNotice(
                `Export queued (${accepted.exportId}). It will be sent to your verified email when ready.`,
              );
            })
            .catch((error: unknown) => {
              setExportError(
                readErrorMessage(error, "The export could not be requested."),
              );
            });
        }}
        open={exportOpen}
        pending={exportRequest.isPending}
        title="Export filtered audit history?"
      />
    </>
  );
}

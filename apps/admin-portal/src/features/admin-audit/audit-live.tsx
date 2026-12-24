"use client";

import { isApiError } from "@template/api-client";
import type {
  AdminAuditExportAcceptedResponse,
  ExportAdminAuditLogsRequest,
} from "@template/api-client/admin-audit-logs";
import {
  useAdminAuditLogs,
  useRequestAdminAuditExport,
} from "@template/api-react/admin-audit-logs";
import { useCurrentPermissions } from "@template/api-react/authentication";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  ExportRequestDialog,
  useCursorNavigation,
} from "@template/ui-core";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
const normalizeSearch = (value: string) => value.trim();

export type ExportSubmission = Readonly<{
  idempotencyKey: string;
  request: Readonly<ExportAdminAuditLogsRequest>;
}>;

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
  const writtenQuery = useRef<string | null>(null);
  const immediateQuery = useRef<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] =
    useState<AdminAuditExportAcceptedResponse | null>(null);
  const [exportSubmission, setExportSubmission] =
    useState<ExportSubmission | null>(null);
  const [previousCanExport, setPreviousCanExport] = useState<boolean | null>(
    null,
  );
  const [deniedAt, setDeniedAt] = useState<number>();
  const [checkingPermission, setCheckingPermission] = useState(false);
  const submittingExport = useRef(false);
  const today = now ?? new Date();

  useEffect(() => {
    if (writtenQuery.current === urlFilters.query) {
      writtenQuery.current = null;
    } else if (immediateQuery.current !== urlFilters.query) {
      setDraftQuery(urlFilters.query);
    }
    if (immediateQuery.current === urlFilters.query) {
      immediateQuery.current = null;
    }
  }, [urlFilters.query]);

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
    const query = normalizeSearch(draftQuery);
    if (query === urlFilters.query || immediateQuery.current === query) {
      return;
    }
    const timeout = window.setTimeout(() => {
      writtenQuery.current = query;
      navigate({ ...urlFilters, query });
    }, SEARCH_DEBOUNCE_MS);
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
  const permissions = useCurrentPermissions({ enabled: false });
  const auditReadRemoved =
    permissions.data?.isAdminPortalEligible === true &&
    !permissions.data.permissions.includes("audit.read");
  const canExport =
    permissions.data?.isAdminPortalEligible === true &&
    permissions.data.permissions.includes("audit.export") &&
    deniedAt !== permissions.dataUpdatedAt;
  const searchPending = normalizeSearch(draftQuery) !== urlFilters.query;
  const rows = useMemo(
    () => list.data?.items.map(mapAuditRecord) ?? [],
    [list.data],
  );

  if (previousCanExport !== canExport) {
    setPreviousCanExport(canExport);
    if (!canExport && exportOpen) {
      setExportOpen(false);
      setExportSubmission(null);
      setExportError(null);
    }
  }

  let model: AuditModel;
  if (auditReadRemoved) {
    model = { permission: "audit.read", state: "forbidden" };
  } else if (!valid) {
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
          !canExport
            ? undefined
            : valid && !searchPending
              ? { pending: exportRequest.isPending, state: "available" }
              : {
                  reason: searchPending
                    ? "Wait for the search filter to be applied before exporting."
                    : "Fix the filters before requesting an export.",
                  state: "unavailable",
                }
        }
        fetching={valid && list.isFetching && !list.isPending}
        filters={{ ...urlFilters, query: draftQuery }}
        model={model}
        notice={
          exportNotice ? (
            <Alert onDismiss={() => setExportNotice(null)} variant="success">
              <span>
                The export request was received
                {["Pending", "Processing"].includes(exportNotice.status)
                  ? " and is being generated in the background"
                  : ` with status ${exportNotice.status}`}
                .{" "}
                {["Pending", "Processing"].includes(exportNotice.status)
                  ? "An email will be sent when the export is ready. "
                  : " "}
                <Link
                  className="font-medium underline"
                  href={`/exports/${encodeURIComponent(exportNotice.exportId)}`}
                >
                  View export status
                </Link>
              </span>
            </Alert>
          ) : null
        }
        onAction={(action) => {
          if (action.type === "viewDetails") setSelectedId(action.eventId);
          if (
            action.type === "exportCsv" &&
            valid &&
            !searchPending &&
            canExport
          ) {
            const { cursor: _cursor, limit: _limit, ...request } = plan.query;
            void _cursor;
            void _limit;
            setExportError(null);
            setExportSubmission({
              idempotencyKey: crypto.randomUUID(),
              request: Object.freeze(request),
            });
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
          const query = normalizeSearch(next.query);
          immediateQuery.current = query;
          setDraftQuery(next.query);
          navigate({ ...next, query });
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
        confirmDisabled={
          deniedAt === permissions.dataUpdatedAt ||
          (permissions.isSuccess && !canExport)
        }
        error={exportError}
        onCancel={() => {
          if (!exportRequest.isPending && !submittingExport.current) {
            setExportOpen(false);
            setExportSubmission(null);
          }
        }}
        onConfirm={() => {
          if (
            exportRequest.isPending ||
            submittingExport.current ||
            !exportSubmission ||
            deniedAt === permissions.dataUpdatedAt
          ) {
            return;
          }
          submittingExport.current = true;
          setCheckingPermission(true);
          setExportError(null);
          void permissions
            .refetch()
            .then(async (currentPermissions) => {
              if (
                currentPermissions.isError ||
                !currentPermissions.data?.isAdminPortalEligible ||
                !currentPermissions.data?.permissions.includes("audit.export")
              ) {
                setExportError(
                  "Your audit export permission could not be confirmed. Try again after refreshing your permissions.",
                );
                return;
              }
              const accepted = await exportRequest
                .mutateAsync(exportSubmission)
                .catch((error: unknown) => {
                  if (isApiError(error) && error.kind === "forbidden") {
                    setDeniedAt(currentPermissions.dataUpdatedAt);
                  }
                  throw error;
                });
              setExportOpen(false);
              setExportSubmission(null);
              setExportNotice(accepted);
            })
            .catch((error: unknown) => {
              setExportError(
                isApiError(error) && error.code === "verified_email_required"
                  ? "Verify your email address before requesting an export." +
                      supportReference(error)
                  : isApiError(error) && error.kind === "forbidden"
                    ? "You are no longer authorized to export audit history." +
                      supportReference(error)
                    : readErrorMessage(
                        error,
                        "The export could not be requested. Retry to safely reuse the same request.",
                      ),
              );
            })
            .finally(() => {
              submittingExport.current = false;
              setCheckingPermission(false);
            });
        }}
        open={exportOpen}
        pending={checkingPermission || exportRequest.isPending}
        title="Export filtered audit history?"
      />
    </>
  );
}

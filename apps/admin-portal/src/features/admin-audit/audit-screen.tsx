"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import {
  Alert,
  Button,
  DownloadIcon,
  FormField,
  Input,
  type TableColumn,
} from "@template/ui-core";
import { AdminPageHeader } from "@/components/integration-status";
import {
  ADMIN_ACTION_UNAVAILABLE,
  ADMIN_FILTERS_UNAVAILABLE,
  AdminDateTime,
  AdminFilterBar,
  AdminForbidden,
  AdminListCard,
  AdminListPager,
  AdminListTable,
  AdminRangeFilter,
  AdminSearchFilter,
  type AdminActionAvailability,
  type UtcDateRange,
} from "@/components/admin-patterns";
import { AnalyticsSelect } from "../admin-analytics-shared/analytics-layout";
import {
  AUDIT_ID_FILTERS,
  DEFAULT_AUDIT_FILTERS,
  auditActionLabel,
  auditActionOptions,
  auditTargetTypeLabel,
  auditTargetTypeOptions,
  hasActiveAuditFilters,
  isKnownAuditAction,
  type AuditAction,
  type AuditEvent,
  type AuditFilterErrors,
  type AuditFilters,
  type AuditIdFilter,
  type AuditModel,
} from "./audit-model";

const ID_FILTER_LABELS: Readonly<Record<AuditIdFilter, string>> = {
  actorUserId: "Administrator ID",
  correlationId: "Correlation ID",
  targetId: "Target ID",
  tenantId: "Target tenant ID",
};

const ID_FILTER_PLACEHOLDERS: Readonly<Record<AuditIdFilter, string>> = {
  actorUserId: "Identity user GUID",
  correlationId: "Request correlation ID",
  targetId: "Resource GUID",
  tenantId: "Affected tenant GUID",
};

const FILTER_ERROR_LABELS: Readonly<Record<keyof AuditFilterErrors, string>> = {
  ...ID_FILTER_LABELS,
  action: "Action",
  query: "Search",
  range: "Period",
  targetType: "Target type",
};

/**
 * Audit history (reference `AdminAuditPage`). Filters, page and actions are
 * controlled and applied by the source. Export and details have their own
 * availability, so a handler alone never enables them.
 */
export function AuditScreen({
  errors = {},
  exportAction,
  fetching = false,
  filters,
  model,
  notice,
  onAction,
  onFiltersChange,
  onFirstPage,
  onNext,
  onPageChange,
  onPrevious,
  onRetry,
  range,
}: Readonly<{
  /** Filters that cannot be sent as they are; nothing is requested. */
  errors?: AuditFilterErrors;
  exportAction?: AdminActionAvailability;
  /** A new page or filter is loading while the previous rows stay visible. */
  fetching?: boolean;
  filters: AuditFilters;
  model: AuditModel;
  notice?: ReactNode;
  onAction?: (action: AuditAction) => void;
  onFiltersChange?: (filters: AuditFilters) => void;
  onFirstPage?: () => void;
  onNext?: () => void;
  onPageChange?: (page: number) => void;
  onPrevious?: () => void;
  onRetry?: () => void;
  /** The UTC days the list covers, when known. */
  range?: UtcDateRange;
}>) {
  const id = useId();
  if (model.state === "forbidden") {
    return (
      <AdminForbidden
        permission={model.permission}
        requestDetails={model.requestDetails}
        resourceLabel="Audit history"
      />
    );
  }

  const change = onFiltersChange
    ? (patch: Partial<AuditFilters>) =>
        onFiltersChange({ ...filters, ...patch })
    : undefined;
  const filtered = hasActiveAuditFilters(filters);
  const errorEntries = Object.entries(errors) as [
    keyof AuditFilterErrors,
    string,
  ][];

  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
        actions={
          exportAction ? (
            <ActionWithReason
              availability={exportAction}
              label="Export CSV"
              leadingIcon={<DownloadIcon />}
              onRequest={
                onAction ? () => onAction({ type: "exportCsv" }) : undefined
              }
            />
          ) : undefined
        }
        description="Every administrative action, who did it and why."
        title="Audit history"
      />
      {notice}
      <AdminListCard
        footer={
          <AdminListPager
            label="Audit pages"
            loading={fetching}
            onNext={onNext}
            onPageChange={onPageChange}
            onPrevious={onPrevious}
            state={model}
          />
        }
        hideTitle
        title="Events"
        toolbar={
          <div className="grid gap-3">
            <AdminFilterBar label="Audit filters">
              <AdminSearchFilter
                className="md:max-w-[320px]"
                hideLabel
                label="Search audit history"
                onChange={change ? (query) => change({ query }) : undefined}
                placeholder="Search actor, target or reason"
                value={filters.query}
              />
              <AdminRangeFilter
                disabledReason={ADMIN_FILTERS_UNAVAILABLE}
                label="Occurred"
                onChange={
                  change ? (next) => change({ range: next }) : undefined
                }
                onSelectCustom={
                  change
                    ? () =>
                        change({
                          from: range?.start ?? "",
                          range: "custom",
                          to: range?.end ?? "",
                        })
                    : undefined
                }
                range={filters.range === "custom" ? undefined : range}
                value={filters.range}
              />
              {filters.range === "custom" ? (
                <>
                  <FormField
                    className="[&>label]:sr-only"
                    inputId={`${id}-from`}
                    label="Start date (UTC)"
                  >
                    <Input
                      aria-invalid={errors.range ? true : undefined}
                      disabled={!change}
                      id={`${id}-from`}
                      max={filters.to || undefined}
                      onChange={(event) =>
                        change?.({ from: event.target.value })
                      }
                      type="date"
                      value={filters.from}
                    />
                  </FormField>
                  <FormField
                    className="[&>label]:sr-only"
                    inputId={`${id}-to`}
                    label="End date (UTC), included"
                  >
                    <Input
                      aria-invalid={errors.range ? true : undefined}
                      disabled={!change}
                      id={`${id}-to`}
                      min={filters.from || undefined}
                      onChange={(event) => change?.({ to: event.target.value })}
                      type="date"
                      value={filters.to}
                    />
                  </FormField>
                </>
              ) : null}
              <AnalyticsSelect
                allLabel="Any action"
                label="Action"
                onChange={change ? (action) => change({ action }) : undefined}
                options={auditActionOptions}
                value={filters.action}
              />
              <AnalyticsSelect
                allLabel="Any target"
                label="Target type"
                onChange={
                  change ? (targetType) => change({ targetType }) : undefined
                }
                options={auditTargetTypeOptions}
                value={filters.targetType}
              />
              {change && filtered ? (
                <Button
                  onClick={() => onFiltersChange?.(DEFAULT_AUDIT_FILTERS)}
                  size="sm"
                  variant="ghost"
                >
                  Clear filters
                </Button>
              ) : null}
            </AdminFilterBar>
            <IdentifierFilters
              errors={errors}
              filters={filters}
              onApply={change}
            />
            {errorEntries.length > 0 ? (
              <Alert
                title="Fix these filters to load audit records"
                variant="warning"
              >
                <ul className="list-disc pl-5">
                  {errorEntries.map(([key, message]) => (
                    <li key={key}>
                      {FILTER_ERROR_LABELS[key]}: {message}
                    </li>
                  ))}
                </ul>
              </Alert>
            ) : null}
            {fetching ? (
              <p className="text-caption text-fg-subtle" role="status">
                Updating audit records…
              </p>
            ) : null}
          </div>
        }
      >
        <AdminListTable
          caption="Audit events"
          columns={auditColumns(onAction)}
          emptyDescription={
            filtered
              ? "No audit records match these filters. Clear filters or widen the period."
              : "No administrative actions were recorded in this period."
          }
          emptyTitle={
            filtered ? "No matching audit records" : "No audit records yet"
          }
          keyField={(row) => row.id}
          loadingLabel="Loading audit events"
          onFirstPage={onFirstPage}
          onPageChange={onPageChange}
          onRetry={onRetry}
          state={model}
        />
      </AdminListCard>
    </section>
  );
}

/**
 * Identifier filters ("More filters"). No administrator, tenant or
 * resource lookup endpoint exists, so these take ids, applied together on
 * submit rather than per keystroke.
 */
function IdentifierFilters({
  errors,
  filters,
  onApply,
}: Readonly<{
  errors: AuditFilterErrors;
  filters: AuditFilters;
  onApply?: (patch: Partial<AuditFilters>) => void;
}>) {
  const id = useId();
  const applied = AUDIT_ID_FILTERS.filter((key) => filters[key]);
  const [open, setOpen] = useState(applied.length > 0);
  const [draft, setDraft] = useState(() => pickIds(filters));
  const [synced, setSynced] = useState(() => pickIds(filters));
  const current = pickIds(filters);
  // Follow filters changed elsewhere (clear, a detail shortcut, the URL).
  if (AUDIT_ID_FILTERS.some((key) => current[key] !== synced[key])) {
    setSynced(current);
    setDraft(current);
    if (AUDIT_ID_FILTERS.some((key) => current[key])) setOpen(true);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = Object.fromEntries(
      AUDIT_ID_FILTERS.map((key) => [key, draft[key].trim()]),
    ) as Record<AuditIdFilter, string>;
    onApply?.(trimmed);
  }

  return (
    <div className="grid gap-3">
      <div>
        <Button
          aria-controls={`${id}-panel`}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          size="sm"
          variant="ghost"
        >
          {open ? "Fewer filters" : "More filters"}
          {applied.length > 0 ? ` (${applied.length})` : ""}
        </Button>
      </div>
      {open ? (
        <form
          aria-label="Identifier filters"
          className="grid gap-3"
          id={`${id}-panel`}
          onSubmit={submit}
        >
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {AUDIT_ID_FILTERS.map((key) => (
              <FormField
                descriptionId={errors[key] ? `${id}-${key}-error` : undefined}
                error={errors[key]}
                inputId={`${id}-${key}`}
                key={key}
                label={ID_FILTER_LABELS[key]}
              >
                <Input
                  aria-describedby={
                    errors[key] ? `${id}-${key}-error` : undefined
                  }
                  aria-invalid={errors[key] ? true : undefined}
                  autoComplete="off"
                  className="font-mono"
                  disabled={!onApply}
                  id={`${id}-${key}`}
                  onChange={(event) =>
                    setDraft({ ...draft, [key]: event.target.value })
                  }
                  placeholder={ID_FILTER_PLACEHOLDERS[key]}
                  spellCheck={false}
                  value={draft[key]}
                />
              </FormField>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!onApply} size="sm" type="submit">
              Apply
            </Button>
            {applied.length > 0 ? (
              <Button
                disabled={!onApply}
                onClick={() =>
                  onApply?.({
                    actorUserId: "",
                    correlationId: "",
                    targetId: "",
                    tenantId: "",
                  })
                }
                size="sm"
                variant="secondary"
              >
                Clear identifiers
              </Button>
            ) : null}
          </div>
        </form>
      ) : null}
    </div>
  );
}

function pickIds(filters: AuditFilters): Record<AuditIdFilter, string> {
  return {
    actorUserId: filters.actorUserId,
    correlationId: filters.correlationId,
    targetId: filters.targetId,
    tenantId: filters.tenantId,
  };
}

/** An operation button with its pending state and, when inert, its reason. */
function ActionWithReason({
  availability,
  label,
  leadingIcon,
  onRequest,
  variant = "secondary",
}: Readonly<{
  availability: AdminActionAvailability;
  label: string;
  leadingIcon?: ReactNode;
  onRequest?: () => void;
  variant?: "secondary" | "ghost";
}>) {
  const pending = availability.state === "available" && availability.pending;
  let reason: string | undefined;
  if (availability.state === "unavailable") {
    reason = availability.reason;
  } else if (!onRequest) {
    reason = ADMIN_ACTION_UNAVAILABLE;
  }
  return (
    <div className="grid justify-items-end gap-1">
      <Button
        disabled={Boolean(reason) || pending}
        leadingIcon={leadingIcon}
        loading={pending}
        onClick={onRequest}
        size="sm"
        variant={variant}
      >
        {label}
      </Button>
      {reason ? (
        <span className="text-caption text-fg-subtle">{reason}</span>
      ) : null}
    </div>
  );
}

const notRecorded = <span className="text-fg-subtle">Not recorded</span>;

/** The action's label; an unfamiliar identifier is shown verbatim. */
export function AuditActionText({ action }: Readonly<{ action: string }>) {
  return isKnownAuditAction(action) ? (
    <>{auditActionLabel(action)}</>
  ) : (
    <span className="font-mono break-all" title="Unrecognized action">
      {action}
    </span>
  );
}

function auditColumns(
  onAction?: (action: AuditAction) => void,
): readonly TableColumn<AuditEvent>[] {
  return [
    {
      header: "When",
      cell: (row) => <AdminDateTime value={row.occurredAtUtc} />,
    },
    {
      header: "Actor",
      cell: (row) => <span className="font-semibold">{row.actorName}</span>,
    },
    {
      header: "Action",
      cell: (row) => <AuditActionText action={row.action} />,
    },
    {
      header: "Target",
      cell: (row) => (
        <div className="min-w-0">
          {row.targetName ? (
            <p className="break-words">{row.targetName}</p>
          ) : (
            <p className="text-caption font-mono break-all">{row.targetId}</p>
          )}
          <p className="text-caption text-fg-muted">
            {auditTargetTypeLabel(row.targetType)}
            {row.targetTenantId ? null : " · Global"}
          </p>
        </div>
      ),
    },
    {
      header: "Reason",
      cell: (row) =>
        row.reason ? (
          <span className="line-clamp-3 break-words">{row.reason}</span>
        ) : (
          notRecorded
        ),
    },
    {
      align: "right",
      header: "Actions",
      hideHeader: true,
      cell: (row) => (
        <ActionWithReason
          availability={{ state: "available" }}
          label="Details"
          onRequest={
            onAction
              ? () => onAction({ eventId: row.id, type: "viewDetails" })
              : undefined
          }
          variant="ghost"
        />
      ),
    },
  ];
}

"use client";

import { Button, Dialog, KeyValueList } from "@template/ui-core";
import { formatAdminDateTime } from "@/components/admin-patterns";
import { formatAuditValue } from "./audit-mappers";
import {
  auditActionLabel,
  auditTargetTypeLabel,
  isKnownAuditAction,
  type AuditEvent,
  type AuditFilters,
} from "./audit-model";
import { AuditActionText } from "./audit-screen";

const muted = (text: string) => <span className="text-fg-subtle">{text}</span>;
const mono = (text: string) => (
  <span className="text-caption font-mono break-all">{text}</span>
);

/**
 * One audit record as returned by the list read (no separate details API
 * exists). Every value is rendered as text; changed values keep their JSON
 * type visible. Shortcuts narrow the list by this record's own ids.
 */
export function AuditEventDialog({
  event,
  onClose,
  onFilter,
}: Readonly<{
  event: AuditEvent | null;
  onClose: () => void;
  onFilter?: (patch: Partial<AuditFilters>) => void;
}>) {
  function filterBy(patch: Partial<AuditFilters>) {
    onFilter?.(patch);
    onClose();
  }

  return (
    <Dialog
      description={
        event
          ? `${auditActionLabel(event.action)} by ${event.actorName}`
          : undefined
      }
      footer={
        event && onFilter ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              onClick={() => filterBy({ actorUserId: event.actorUserId })}
              size="sm"
              variant="secondary"
            >
              This administrator&apos;s activity
            </Button>
            <Button
              onClick={() =>
                filterBy({
                  targetId: event.targetId,
                  targetType: event.targetType,
                })
              }
              size="sm"
              variant="secondary"
            >
              History of this target
            </Button>
          </div>
        ) : undefined
      }
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open={event !== null}
      title="Audit event"
    >
      {event ? (
        <div className="grid min-w-0 gap-5">
          <KeyValueList
            items={[
              {
                label: "When",
                value:
                  formatAdminDateTime(event.occurredAtUtc) ??
                  event.occurredAtUtc,
              },
              {
                label: "Administrator",
                value: (
                  <div className="grid gap-0.5">
                    <span>{event.actorName}</span>
                    <span className="text-caption text-fg-muted">
                      User ID {mono(event.actorUserId)}
                    </span>
                    {event.actorStakeholderId ? (
                      <span className="text-caption text-fg-muted">
                        Stakeholder ID {mono(event.actorStakeholderId)}
                      </span>
                    ) : null}
                  </div>
                ),
              },
              {
                label: "Administrator's tenant",
                value: event.actorTenantId
                  ? mono(event.actorTenantId)
                  : muted("None"),
              },
              {
                label: "Action",
                value: (
                  <div className="grid gap-0.5">
                    <AuditActionText action={event.action} />
                    {isKnownAuditAction(event.action)
                      ? mono(event.action)
                      : muted("Unrecognized action")}
                  </div>
                ),
              },
              {
                label: "Target",
                value: (
                  <div className="grid gap-0.5">
                    <span>
                      {event.targetName ?? muted("Name not recorded")}
                    </span>
                    <span className="text-caption text-fg-muted">
                      {auditTargetTypeLabel(event.targetType)} ·{" "}
                      {mono(event.targetId)}
                    </span>
                  </div>
                ),
              },
              {
                label: "Affected tenant",
                value: event.targetTenantId
                  ? mono(event.targetTenantId)
                  : muted("Global (not tenant-scoped)"),
              },
              {
                label: "Reason",
                value: event.reason ? (
                  <span className="whitespace-pre-wrap">{event.reason}</span>
                ) : (
                  muted("Not recorded")
                ),
              },
              {
                label: "Correlation ID",
                value: (
                  <span className="flex flex-wrap items-center gap-2">
                    {mono(event.correlationId)}
                    {onFilter ? (
                      <Button
                        onClick={() =>
                          filterBy({ correlationId: event.correlationId })
                        }
                        size="sm"
                        variant="ghost"
                      >
                        Same request
                      </Button>
                    ) : null}
                  </span>
                ),
              },
              {
                label: "Flow ID",
                value: event.flowId ? mono(event.flowId) : muted("None"),
              },
              { label: "Event ID", value: mono(event.id) },
            ]}
          />
          <AuditChanges changes={event.changes} />
        </div>
      ) : null}
    </Dialog>
  );
}

function AuditChanges({
  changes,
}: Readonly<{ changes: AuditEvent["changes"] }>) {
  if (!changes || changes.length === 0) {
    return (
      <p className="text-small text-fg-muted">
        No field changes were recorded for this action.
      </p>
    );
  }
  return (
    <section aria-label="Changes" className="grid min-w-0 gap-2">
      <h3 className="text-label text-fg font-semibold">Changes</h3>
      <div className="border-border min-w-0 overflow-x-auto rounded-lg border">
        <table className="text-small w-full min-w-[420px] border-collapse">
          <caption className="sr-only">Previous and current values</caption>
          <thead>
            <tr className="text-fg-subtle text-left">
              <th className="px-3 py-2 font-medium" scope="col">
                Field
              </th>
              <th className="px-3 py-2 font-medium" scope="col">
                Previous
              </th>
              <th className="px-3 py-2 font-medium" scope="col">
                Current
              </th>
            </tr>
          </thead>
          <tbody>
            {changes.map((change) => (
              <tr
                className="border-border border-t align-top"
                key={change.field}
              >
                <th className="px-3 py-2 font-mono font-medium" scope="row">
                  {change.field}
                </th>
                <td className="px-3 py-2">
                  <AuditValue value={change.previous} />
                </td>
                <td className="px-3 py-2">
                  <AuditValue value={change.current} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AuditValue({
  value,
}: Readonly<{ value: Parameters<typeof formatAuditValue>[0] }>) {
  return (
    <pre
      className={
        "text-caption max-h-48 max-w-[28rem] overflow-auto font-mono break-all whitespace-pre-wrap" +
        (value === null ? " text-fg-subtle" : " text-fg")
      }
    >
      {formatAuditValue(value)}
    </pre>
  );
}

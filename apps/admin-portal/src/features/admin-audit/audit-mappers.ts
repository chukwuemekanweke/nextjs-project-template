import type {
  AdminAuditJsonValue,
  AdminAuditLogItem,
} from "@template/api-client/admin-audit-logs";
import type { AuditChange, AuditEvent } from "./audit-model";

/** One backend record as a row; nothing is derived or filled in. */
export function mapAuditRecord(item: AdminAuditLogItem): AuditEvent {
  return {
    action: item.action,
    actorName: item.actor.displayName,
    actorStakeholderId: item.actor.stakeholderId ?? null,
    actorTenantId: item.actorTenantId ?? null,
    actorUserId: item.actor.userId,
    changes: mapChanges(item.changes),
    correlationId: item.correlationId,
    flowId: item.flowId ?? null,
    id: item.id,
    occurredAtUtc: item.occurredAtUtc,
    reason: item.reason ?? null,
    targetId: item.target.id,
    targetName: item.target.displayName ?? null,
    targetTenantId: item.targetTenantId ?? null,
    targetType: item.target.type,
  };
}

function isRecord(
  value: unknown,
): value is Readonly<Record<string, AdminAuditJsonValue>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * `{"field": {"previous": …, "current": …}}` as rows, in backend order.
 * A malformed entry keeps its raw value as `current` rather than being
 * dropped, so nothing recorded disappears from view.
 */
function mapChanges(
  changes: AdminAuditLogItem["changes"] | undefined,
): readonly AuditChange[] | null {
  if (!isRecord(changes)) return null;
  return Object.entries(changes).map(([field, change]) =>
    isRecord(change) && "previous" in change && "current" in change
      ? {
          current: change.current ?? null,
          field,
          previous: change.previous ?? null,
        }
      : {
          current: (change as AdminAuditJsonValue) ?? null,
          field,
          previous: null,
        },
  );
}

/**
 * A recorded value as plain text that keeps its JSON type visible:
 * strings are quoted, so `"true"` and `true`, `"1"` and `1`, and `"null"`
 * and `null` stay distinct. Objects and arrays are indented JSON. The
 * result is rendered as a React text node, never as HTML.
 */
export function formatAuditValue(value: AdminAuditJsonValue): string {
  if (value !== null && typeof value === "object") {
    return JSON.stringify(value, null, 2);
  }
  return JSON.stringify(value);
}

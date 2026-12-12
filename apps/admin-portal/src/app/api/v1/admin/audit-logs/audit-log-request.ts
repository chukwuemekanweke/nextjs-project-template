import "server-only";

import {
  validateAdminAuditLogsQuery,
  type ListAdminAuditLogsQuery,
} from "@template/api-client/admin-audit-logs";

/*
 * Allowlisted query for the audit journal BFF. Only the documented filters
 * are read from the browser URL and each is validated with the backend's
 * rules; anything else (including tokens or tenant headers smuggled as
 * parameters) is dropped. `TenantId` only narrows results to the affected
 * tenant: authorization is the backend's `audit.read`, never this value.
 */

export type ParsedAuditLogQuery =
  | Readonly<{ ok: true; value: ListAdminAuditLogsQuery }>
  | Readonly<{
      ok: false;
      errors: Readonly<Record<string, ReadonlyArray<string>>>;
    }>;

const STRING_PARAMS = [
  ["Search", "search"],
  ["Action", "action"],
  ["ActorUserId", "actorUserId"],
  ["TargetType", "targetType"],
  ["TargetId", "targetId"],
  ["TenantId", "tenantId"],
  ["CorrelationId", "correlationId"],
  ["FromUtc", "fromUtc"],
  ["ToUtc", "toUtc"],
] as const;

const INTEGER = /^\d{1,9}$/;

export function parseAuditLogQuery(url: string): ParsedAuditLogQuery {
  const params = new URL(url).searchParams;
  const value: ListAdminAuditLogsQuery = {};
  const errors: Record<string, string[]> = {};
  for (const [name, key] of STRING_PARAMS) {
    const raw = params.get(name)?.trim();
    if (raw) value[key] = raw;
  }
  const cursor = params.get("Cursor");
  if (cursor) value.cursor = cursor;
  for (const [name, key] of [["Limit", "limit"]] as const) {
    const raw = params.get(name);
    if (raw === null || raw === "") continue;
    if (!INTEGER.test(raw)) {
      errors[name] = [`${name} must be a positive whole number.`];
      continue;
    }
    value[key] = Number(raw);
  }
  const names = Object.fromEntries(
    [...STRING_PARAMS, ["Cursor", "cursor"], ["Limit", "limit"]].map(
      ([name, key]) => [key, name],
    ),
  ) as Record<keyof ListAdminAuditLogsQuery, string>;
  for (const [key, message] of Object.entries(
    validateAdminAuditLogsQuery(value),
  )) {
    const name = names[key as keyof ListAdminAuditLogsQuery];
    errors[name] ??= [message];
  }
  return Object.keys(errors).length > 0
    ? { errors, ok: false }
    : { ok: true, value };
}

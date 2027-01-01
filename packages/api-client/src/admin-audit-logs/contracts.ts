/**
 * Wire contracts for the read-only administrative audit journal
 * (`api/v1/admin/audit-logs`, backend `AdminAuditLogsController.List`).
 *
 * Needs `audit.read` and an active session; no step-up. The journal is
 * platform-wide: `tenantId` matches the affected (target) tenant and only
 * narrows results, it never grants access. `fromUtc` is inclusive and
 * `toUtc` exclusive. Results are ordered by `occurredAtUtc`, then `id`,
 * newest first. The asynchronous CSV export uses the same filters without
 * cursor/limit and is exposed separately by `exportAdminAuditLogs`.
 */

/** A JSON value exactly as returned (`changes` is structured, not a string). */
export type AdminAuditJsonValue =
  | string
  | number
  | boolean
  | null
  | AdminAuditJsonValue[]
  | { [key: string]: AdminAuditJsonValue };

/** One changed field: `{"previous": …, "current": …}`. */
export type AdminAuditFieldChange = {
  previous: AdminAuditJsonValue;
  current: AdminAuditJsonValue;
};

export type AdminAuditActor = {
  /** The administrator's Identity user id. */
  userId: string;
  /** The administrator's stakeholder, when they have one. */
  stakeholderId: string | null;
  /** Snapshot taken when the action was recorded. */
  displayName: string;
};

export type AdminAuditTarget = {
  /** A target type from `adminAuditTargetTypes`, or a newer backend value. */
  type: string;
  id: string;
  /** Snapshot taken when the action was recorded, when one was available. */
  displayName: string | null;
};

export type AdminAuditLogItem = {
  id: string;
  occurredAtUtc: string;
  actor: AdminAuditActor;
  /** An action from `adminAuditActions`, or a newer backend value. */
  action: string;
  target: AdminAuditTarget;
  reason: string | null;
  /** The administrator's own tenant; not the affected tenant. */
  actorTenantId: string | null;
  /** The affected tenant; `null` for a deliberately global target. */
  targetTenantId: string | null;
  correlationId: string;
  flowId: string | null;
  /** Changed fields, or `null` when the action records none. */
  changes: Record<string, AdminAuditFieldChange> | null;
};

export type AdminAuditLogPage = {
  items: AdminAuditLogItem[];
  nextCursor: string | null;
};

export type ListAdminAuditLogsQuery = {
  /** Literal, case-insensitive match on actor name, target name and reason. */
  search?: string;
  action?: string;
  /** Identity user id of the administrator. */
  actorUserId?: string;
  targetType?: string;
  targetId?: string;
  /** The affected (target) tenant. */
  tenantId?: string;
  correlationId?: string;
  /** Inclusive ISO 8601 UTC timestamp. */
  fromUtc?: string;
  /** Exclusive ISO 8601 UTC timestamp. */
  toUtc?: string;
  /** Opaque continuation token returned by the previous response. */
  cursor?: string;
  /** 1–100; the backend defaults to 20. */
  limit?: number;
};

export type ExportAdminAuditLogsRequest = Omit<
  ListAdminAuditLogsQuery,
  "cursor" | "limit"
>;

export type AdminAuditExportAcceptedResponse = {
  exportId: string;
  status: "Pending" | (string & {});
};

/**
 * Backend `AdministrativeAuditActions.All`: actions recorded today. Never
 * renamed; a retired action moves to `adminAuditRetiredActions`.
 */
export const adminAuditActions = [
  "users.locked",
  "users.unlocked",
  "users.roles.assigned",
  "users.roles.removed",
  "users.sessions.revoked",
  "users.sessions.revoked-all",
  "subscriptions.allocated",
  "subscriptions.cancelled",
  "subscriptions.cancellation-scheduled",
  "subscriptions.purchase-fulfillment-retry-requested",
  "subscription-plans.created",
  "subscription-plans.updated",
  "subscription-plans.activated",
  "subscription-plans.deactivated",
  "providers.activated",
  "providers.deactivated",
  "payment-providers.activated",
  "payment-providers.deactivated",
] as const;

/**
 * Backend `AdministrativeAuditActions.Retired`: no longer recorded but still
 * valid filters for historical records. Empty today.
 */
export const adminAuditRetiredActions: readonly string[] = [];

/** Backend `AdministrativeAuditTargetTypes.All`. */
export const adminAuditTargetTypes = [
  "User",
  "AuthenticationSession",
  "Subscription",
  "SubscriptionPlan",
  "Provider",
  "PaymentProvider",
] as const;

export type AdminAuditAction = (typeof adminAuditActions)[number];
export type AdminAuditTargetType = (typeof adminAuditTargetTypes)[number];

/** Backend `AdministrativeAuditFilterValidator` and list validator bounds. */
export const adminAuditSearchMinLength = 2;
export const adminAuditSearchMaxLength = 100;
export const adminAuditCorrelationIdMaxLength = 128;
export const adminAuditMaxLimit = 100;
export const adminAuditDefaultLimit = 20;

/** Actions the backend accepts as a filter (current and retired). */
export function isAdminAuditQueryableAction(value: string): boolean {
  return (
    (adminAuditActions as readonly string[]).includes(value) ||
    adminAuditRetiredActions.includes(value)
  );
}

export function isAdminAuditTargetType(
  value: string,
): value is AdminAuditTargetType {
  return (adminAuditTargetTypes as readonly string[]).includes(value);
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMPTY_GUID = "00000000-0000-0000-0000-000000000000";
const ISO_TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,7})?)?(Z|[+-]\d{2}:\d{2})$/;

const isAuditGuid = (value: string) => GUID.test(value) && value !== EMPTY_GUID;
const isTimestamp = (value: string) =>
  ISO_TIMESTAMP.test(value) && !Number.isNaN(Date.parse(value));

/**
 * The backend validator's rules (`AdministrativeAuditFilterValidator`,
 * `ListAdministrativeAuditLogsValidator`), checked before a request is
 * sent. Returns one message per invalid field, keyed by query field; an
 * empty object means the query is valid. The backend stays authoritative.
 */
export function validateAdminAuditLogsQuery(
  query: ListAdminAuditLogsQuery,
): Partial<Record<keyof ListAdminAuditLogsQuery, string>> {
  const errors: Partial<Record<keyof ListAdminAuditLogsQuery, string>> = {};
  const search = query.search?.trim();
  if (
    search &&
    (search.length < adminAuditSearchMinLength ||
      search.length > adminAuditSearchMaxLength)
  ) {
    errors.search = `Search must contain between ${adminAuditSearchMinLength} and ${adminAuditSearchMaxLength} characters.`;
  }
  if (query.action && !isAdminAuditQueryableAction(query.action)) {
    errors.action = "Choose a known audit action.";
  }
  if (query.targetType && !isAdminAuditTargetType(query.targetType)) {
    errors.targetType = "Choose a known target type.";
  }
  for (const [key, label] of [
    ["actorUserId", "Administrator ID"],
    ["targetId", "Target ID"],
    ["tenantId", "Target tenant ID"],
  ] as const) {
    const value = query[key];
    if (value && !isAuditGuid(value)) {
      errors[key] = `${label} must be a non-empty GUID.`;
    }
  }
  if (
    query.correlationId &&
    query.correlationId.trim().length > adminAuditCorrelationIdMaxLength
  ) {
    errors.correlationId = `Correlation ID must be at most ${adminAuditCorrelationIdMaxLength} characters.`;
  }
  for (const key of ["fromUtc", "toUtc"] as const) {
    const value = query[key];
    if (value && !isTimestamp(value)) {
      errors[key] = "Use an ISO 8601 timestamp with an offset.";
    }
  }
  if (
    query.fromUtc &&
    query.toUtc &&
    !errors.fromUtc &&
    !errors.toUtc &&
    Date.parse(query.toUtc) <= Date.parse(query.fromUtc)
  ) {
    errors.toUtc = "The end must be later than the start.";
  }
  if (
    query.limit !== undefined &&
    (!Number.isSafeInteger(query.limit) ||
      query.limit < 1 ||
      query.limit > adminAuditMaxLimit)
  ) {
    errors.limit = `Limit must be between 1 and ${adminAuditMaxLimit}.`;
  }
  return errors;
}

export const adminAuditLogsOperations = {
  list: { method: "GET", path: "/api/v1/admin/audit-logs" },
  requestExport: { method: "POST", path: "/api/v1/admin/audit-logs/export" },
} as const;

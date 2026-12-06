import {
  adminAuditActions,
  adminAuditDefaultPageSize,
  adminAuditRetiredActions,
  adminAuditTargetTypes,
  validateAdminAuditLogsQuery,
  type AdminAuditJsonValue,
  type ListAdminAuditLogsQuery,
} from "@template/api-client/admin-audit-logs";
import {
  isValidUtcDateRange,
  parseAdminRangePreset,
  resolveUtcRange,
  type AdminListState,
  type AdminOption,
  type AdminReportingRange,
  type UtcDateRange,
} from "@/components/admin-patterns";

/*
 * Administrative audit history view model (ADM-AUDIT), backed by
 * `api/v1/admin/audit-logs` (CAF-FE-022). Every filter is applied by the
 * backend; the page never filters a loaded page locally. Values the
 * backend does not return stay `null` and render as "Not recorded", never
 * as invented text. `actorTenantId` (the administrator's tenant) and
 * `targetTenantId` (the affected tenant) are kept apart, as are
 * `actorUserId` (Identity user) and `actorStakeholderId`.
 */

export type AuditChange = Readonly<{
  field: string;
  previous: AdminAuditJsonValue;
  current: AdminAuditJsonValue;
}>;

export type AuditEvent = Readonly<{
  id: string;
  occurredAtUtc: string;
  actorName: string;
  actorUserId: string;
  actorStakeholderId: string | null;
  actorTenantId: string | null;
  /** Backend identifier, never rewritten. */
  action: string;
  targetType: string;
  targetId: string;
  targetName: string | null;
  /** `null` for a deliberately global target. */
  targetTenantId: string | null;
  reason: string | null;
  correlationId: string;
  flowId: string | null;
  /** `null` when the action records no field changes. */
  changes: readonly AuditChange[] | null;
}>;

export type AuditModel = AdminListState<AuditEvent>;

export type AuditAction =
  | Readonly<{ type: "viewDetails"; eventId: string }>
  | Readonly<{ type: "exportCsv" }>;

export type AuditFilters = Readonly<{
  query: string;
  action: string;
  targetType: string;
  /** Identity user id of the administrator. */
  actorUserId: string;
  targetId: string;
  /** The affected (target) tenant. */
  tenantId: string;
  correlationId: string;
  range: AdminReportingRange;
  /** Inclusive UTC calendar days, only for `range: "custom"`. */
  from: string;
  to: string;
}>;

/** Filters that take an identifier rather than a choice from a list. */
export const AUDIT_ID_FILTERS = [
  "actorUserId",
  "targetId",
  "tenantId",
  "correlationId",
] as const;
export type AuditIdFilter = (typeof AUDIT_ID_FILTERS)[number];

export const DEFAULT_AUDIT_FILTERS: AuditFilters = {
  action: "",
  actorUserId: "",
  correlationId: "",
  from: "",
  query: "",
  range: "30d",
  targetId: "",
  targetType: "",
  tenantId: "",
  to: "",
};

/** The backend default; no page-size selector exists in the shared pager. */
export const AUDIT_PAGE_SIZE = adminAuditDefaultPageSize;

/* ------------------------------------------------------------------------ */
/* Labels                                                                    */
/* ------------------------------------------------------------------------ */

const ACTION_LABELS: Readonly<Record<string, string>> = {
  "payment-providers.activated": "Payment provider activated",
  "payment-providers.deactivated": "Payment provider deactivated",
  "providers.activated": "Provider activated",
  "providers.deactivated": "Provider deactivated",
  "subscription-plans.activated": "Plan activated",
  "subscription-plans.created": "Plan created",
  "subscription-plans.deactivated": "Plan deactivated",
  "subscription-plans.updated": "Plan updated",
  "subscriptions.allocated": "Subscription allocated",
  "subscriptions.cancellation-scheduled": "Cancellation scheduled",
  "subscriptions.cancelled": "Subscription cancelled",
  "subscriptions.purchase-fulfillment-retry-requested":
    "Fulfillment retry requested",
  "users.locked": "Account locked",
  "users.roles.assigned": "Role assigned",
  "users.roles.removed": "Role removed",
  "users.sessions.revoked": "Session revoked",
  "users.sessions.revoked-all": "All sessions revoked",
  "users.unlocked": "Account unlocked",
};

const TARGET_TYPE_LABELS: Readonly<Record<string, string>> = {
  AuthenticationSession: "Session",
  PaymentProvider: "Payment provider",
  Provider: "Provider",
  Subscription: "Subscription",
  SubscriptionPlan: "Plan",
  User: "User",
};

/** Readable action; an identifier from a newer backend is shown as is. */
export function auditActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

export function isKnownAuditAction(action: string): boolean {
  return action in ACTION_LABELS;
}

export function auditTargetTypeLabel(targetType: string): string {
  return TARGET_TYPE_LABELS[targetType] ?? targetType;
}

/** Filter options from the backend catalog; values are the identifiers. */
export const auditActionOptions: readonly AdminOption[] = [
  ...adminAuditActions.map((value) => ({
    label: auditActionLabel(value),
    value,
  })),
  ...adminAuditRetiredActions.map((value) => ({
    label: `${auditActionLabel(value)} (retired)`,
    value,
  })),
];

export const auditTargetTypeOptions: readonly AdminOption[] =
  adminAuditTargetTypes.map((value) => ({
    label: auditTargetTypeLabel(value),
    value,
  }));

/* ------------------------------------------------------------------------ */
/* URL state                                                                 */
/* ------------------------------------------------------------------------ */

type SearchParamsLike = Readonly<{ get(name: string): string | null }>;

const FILTER_PARAMS: Readonly<Record<keyof AuditFilters, string>> = {
  action: "action",
  actorUserId: "actor",
  correlationId: "correlation",
  from: "from",
  query: "q",
  range: "range",
  targetId: "target",
  targetType: "targetType",
  tenantId: "tenant",
  to: "to",
};

const clean = (value: string | null | undefined) => (value ?? "").trim();

/**
 * Filters from the URL. Values are kept as typed so an invalid one is
 * reported beside its field instead of being silently dropped; only the
 * period falls back to the default when it is not a valid choice.
 */
export function parseAuditFilters(params: SearchParamsLike): AuditFilters {
  const from = clean(params.get(FILTER_PARAMS.from));
  const to = clean(params.get(FILTER_PARAMS.to));
  const rawRange = params.get(FILTER_PARAMS.range);
  const range: AdminReportingRange =
    rawRange === "custom"
      ? "custom"
      : (parseAdminRangePreset(rawRange) ?? DEFAULT_AUDIT_FILTERS.range);
  return {
    action: clean(params.get(FILTER_PARAMS.action)),
    actorUserId: clean(params.get(FILTER_PARAMS.actorUserId)),
    correlationId: clean(params.get(FILTER_PARAMS.correlationId)),
    from: range === "custom" ? from : "",
    query: params.get(FILTER_PARAMS.query) ?? "",
    range,
    targetId: clean(params.get(FILTER_PARAMS.targetId)),
    targetType: clean(params.get(FILTER_PARAMS.targetType)),
    tenantId: clean(params.get(FILTER_PARAMS.tenantId)),
    to: range === "custom" ? to : "",
  };
}

export function parseAuditPage(params: SearchParamsLike): number {
  const raw = params.get("page") ?? "";
  const page = Number(raw);
  return /^\d{1,9}$/.test(raw) && page >= 1 ? page : 1;
}

/** Non-default filters and the page (omitted when 1) for the URL. */
export function auditUrlSearchParams(
  filters: AuditFilters,
  page = 1,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of Object.keys(FILTER_PARAMS) as (keyof AuditFilters)[]) {
    if ((key === "from" || key === "to") && filters.range !== "custom") {
      continue;
    }
    const value = key === "query" ? filters.query.trim() : clean(filters[key]);
    if (value && value !== DEFAULT_AUDIT_FILTERS[key]) {
      params.set(FILTER_PARAMS[key], value);
    }
  }
  if (page > 1) params.set("page", String(page));
  return params;
}

/** True when anything narrows the default list (affects the empty copy). */
export function hasActiveAuditFilters(filters: AuditFilters): boolean {
  return auditUrlSearchParams(filters).size > 0;
}

/* ------------------------------------------------------------------------ */
/* Backend query                                                             */
/* ------------------------------------------------------------------------ */

const DAY_MS = 86_400_000;

/**
 * The period as inclusive UTC days. Audit timestamps are UTC and the
 * shared range filter always reads "(UTC)", so a day is a UTC day.
 */
export function resolveAuditRange(
  filters: AuditFilters,
  now: Date,
): UtcDateRange | null {
  if (filters.range !== "custom") return resolveUtcRange(filters.range, now);
  const range = { end: filters.to, start: filters.from };
  return isValidUtcDateRange(range) ? range : null;
}

/** `[start 00:00Z, day after end 00:00Z)`: the end day is fully included. */
export function auditUtcBounds(range: UtcDateRange): {
  fromUtc: string;
  toUtc: string;
} {
  const start = Date.parse(`${range.start}T00:00:00Z`);
  const endExclusive = Date.parse(`${range.end}T00:00:00Z`) + DAY_MS;
  return {
    fromUtc: new Date(start).toISOString(),
    toUtc: new Date(endExclusive).toISOString(),
  };
}

export type AuditFilterErrors = Partial<
  Record<"query" | "action" | "targetType" | "range" | AuditIdFilter, string>
>;

export type AuditQueryPlan = Readonly<{
  query: ListAdminAuditLogsQuery;
  /** Non-empty when the filters cannot be sent as they are. */
  errors: AuditFilterErrors;
}>;

/**
 * The exact backend query for the filters and page, checked with the
 * backend's rules first so an invalid request is never issued. Empty
 * filters are omitted.
 */
export function buildAuditQuery(
  filters: AuditFilters,
  page: number,
  now: Date,
): AuditQueryPlan {
  const range = resolveAuditRange(filters, now);
  const candidate: ListAdminAuditLogsQuery = {
    action: filters.action || undefined,
    actorUserId: filters.actorUserId || undefined,
    correlationId: filters.correlationId || undefined,
    page,
    pageSize: AUDIT_PAGE_SIZE,
    search: filters.query.trim() || undefined,
    targetId: filters.targetId || undefined,
    targetType: filters.targetType || undefined,
    tenantId: filters.tenantId || undefined,
    ...(range ? auditUtcBounds(range) : {}),
  };
  // Only effective filters: they form the query cache key.
  const query = Object.fromEntries(
    Object.entries(candidate).filter(([, value]) => value !== undefined),
  ) as ListAdminAuditLogsQuery;
  const backend = validateAdminAuditLogsQuery(query);
  const errors: AuditFilterErrors = {
    ...(backend.search ? { query: backend.search } : {}),
    ...(backend.action ? { action: backend.action } : {}),
    ...(backend.targetType ? { targetType: backend.targetType } : {}),
    ...(backend.actorUserId ? { actorUserId: backend.actorUserId } : {}),
    ...(backend.targetId ? { targetId: backend.targetId } : {}),
    ...(backend.tenantId ? { tenantId: backend.tenantId } : {}),
    ...(backend.correlationId ? { correlationId: backend.correlationId } : {}),
    ...(range
      ? {}
      : { range: "Choose a start date on or before the end date." }),
  };
  return { errors, query };
}

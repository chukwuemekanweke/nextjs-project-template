import { isApiError } from "@template/api-client";
import {
  adminAllocationReasonMaxLength,
  type AdminBillingAccountOwnerType,
  type AllocateAdminSubscriptionRequest,
} from "@template/api-client/admin-subscriptions";
import { z } from "zod";
import {
  describeAdminActionFailure,
  isStepUpFailure,
} from "@/components/admin-patterns";
import { ownerTypeLabel } from "./subscriptions-model";

/*
 * Complimentary subscription allocation (CAF-FE-016) on
 * `POST api/v1/admin/subscriptions/allocations`. The draft holds what the
 * administrator chose; validation mirrors only the backend's input rules
 * (required fields, interval offered by the plan, future start, end after
 * start, reason length). Overlap, eligibility, tenant membership and the
 * entitlement dates stay the backend's: nothing here computes a period end,
 * a price or a status. Allocations never renew and are never a payment.
 */

export const ALLOCATION_REASON_MAX_LENGTH = adminAllocationReasonMaxLength;
export const ALLOCATION_SOURCE = "AdminAllocation";
/** Page size for the tenant and user lookups. */
export const ALLOCATION_LOOKUP_PAGE_SIZE = 20;

export type AllocationTenant = Readonly<{ id: string; name: string }>;

/**
 * A user picked from the admin user directory, identified by their
 * stakeholder (the allocation owner), never by their sign-in user id.
 */
export type AllocationUser = Readonly<{
  stakeholderId: string;
  tenantId: string;
  name: string;
  email: string;
}>;

/** An allocatable plan from the admin plans read. */
export type AllocationPlan = Readonly<{
  id: string;
  name: string;
  /** Intervals the plan offers (`Monthly`, `Yearly`), from its prices. */
  intervals: readonly string[];
}>;

export type AllocationDraft = Readonly<{
  ownerType: AdminBillingAccountOwnerType;
  tenant: AllocationTenant | null;
  user: AllocationUser | null;
  planId: string;
  billingInterval: string;
  /** `YYYY-MM-DD` (UTC day) or empty to start now. */
  startDate: string;
  /** `YYYY-MM-DD` (UTC day) or empty for one billing interval. */
  endDate: string;
  reason: string;
}>;

export const EMPTY_ALLOCATION_DRAFT: AllocationDraft = {
  billingInterval: "",
  endDate: "",
  ownerType: "Tenant",
  planId: "",
  reason: "",
  startDate: "",
  tenant: null,
  user: null,
};

export type AllocationField =
  | "tenant"
  | "user"
  | "planId"
  | "billingInterval"
  | "startDate"
  | "endDate"
  | "reason";

export type AllocationErrors = Partial<Record<AllocationField, string>>;

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar day in `YYYY-MM-DD` form. */
export function isIsoDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month! - 1 &&
    date.getUTCDate() === day
  );
}

/** Today's UTC day as `YYYY-MM-DD`. */
export function utcToday(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Midnight UTC of a `YYYY-MM-DD` day; no local-time conversion. */
export function utcDayStart(day: string): string {
  return `${day}T00:00:00Z`;
}

export const intervalLabel = (interval: string) =>
  interval === "Monthly"
    ? "Monthly"
    : interval === "Yearly"
      ? "Yearly"
      : interval;

/**
 * Input validation before review. `plans` are the active plans currently
 * offered; a plan that is no longer among them cannot be submitted.
 */
export function validateAllocation(
  draft: AllocationDraft,
  plans: readonly AllocationPlan[],
  today: string,
): AllocationErrors {
  const errors: { -readonly [K in AllocationField]?: string } = {};
  if (!draft.tenant) errors.tenant = "Choose a tenant.";
  if (draft.ownerType === "Stakeholder") {
    if (!draft.user) errors.user = "Choose a user in this tenant.";
    else if (draft.tenant && draft.user.tenantId !== draft.tenant.id)
      errors.user = "This user is not in the selected tenant. Choose again.";
  }
  const plan = plans.find((candidate) => candidate.id === draft.planId);
  if (!draft.planId) errors.planId = "Choose a plan.";
  else if (!plan)
    errors.planId = "This plan is no longer available. Choose an active plan.";
  else if (!draft.billingInterval)
    errors.billingInterval = "Choose a billing interval.";
  else if (!plan.intervals.includes(draft.billingInterval))
    errors.billingInterval = "This plan does not offer that interval.";
  if (draft.startDate) {
    if (!isIsoDate(draft.startDate)) errors.startDate = "Enter a valid date.";
    else if (draft.startDate <= today)
      errors.startDate =
        "Choose a later day, or leave empty to start immediately.";
  }
  if (draft.endDate) {
    const after =
      draft.startDate && isIsoDate(draft.startDate) ? draft.startDate : today;
    if (!isIsoDate(draft.endDate)) errors.endDate = "Enter a valid date.";
    else if (draft.endDate <= after)
      errors.endDate = draft.startDate
        ? "End after the start date."
        : "End after today.";
  }
  const reason = draft.reason.trim();
  if (!reason)
    errors.reason = "Enter a reason. It is recorded in audit history.";
  else if (reason.length > ALLOCATION_REASON_MAX_LENGTH)
    errors.reason = `Use ${ALLOCATION_REASON_MAX_LENGTH} characters or fewer.`;
  return errors;
}

/**
 * Form schema (`useValidatedForm`): the same rules as `validateAllocation`,
 * reported on their fields, for the plans currently offered.
 */
export function allocationFormSchema(
  plans: readonly AllocationPlan[],
  today: string,
) {
  return z.custom<AllocationDraft>().superRefine((draft, ctx) => {
    for (const [path, message] of Object.entries(
      validateAllocation(draft, plans, today),
    )) {
      ctx.addIssue({ code: "custom", message, path: [path] });
    }
  });
}

/** The request without its idempotency key. */
export type AllocationRequestBody = Omit<
  AllocateAdminSubscriptionRequest,
  "idempotencyKey"
>;

export type AllocationIntent = Readonly<{
  request: AllocationRequestBody;
  /** What the administrator confirms; built from the same draft. */
  summary: readonly AllocationSummaryRow[];
  /** "Allocate Pro to Acme" for the verification dialog. */
  title: string;
}>;

export type AllocationDecision =
  | Readonly<{ kind: "blocked" }>
  | Readonly<{ kind: "invalid"; errors: AllocationErrors }>
  | Readonly<{ kind: "confirm"; intent: AllocationIntent }>;

/** Validates and, when valid, returns the exact request to confirm. */
export function decideAllocation(
  draft: AllocationDraft,
  plans: readonly AllocationPlan[],
  pending: boolean,
  today: string,
): AllocationDecision {
  if (pending) return { kind: "blocked" };
  const errors = validateAllocation(draft, plans, today);
  if (Object.keys(errors).length > 0 || !draft.tenant) {
    return { errors, kind: "invalid" };
  }
  const plan = plans.find((candidate) => candidate.id === draft.planId);
  const request: AllocationRequestBody = {
    allocationSource: ALLOCATION_SOURCE,
    autoRenew: false,
    billingAccountOwnerType: draft.ownerType,
    billingInterval: draft.billingInterval,
    ...(draft.endDate ? { endAtUtc: utcDayStart(draft.endDate) } : {}),
    planId: draft.planId,
    reason: draft.reason.trim(),
    ...(draft.ownerType === "Stakeholder" && draft.user
      ? { stakeholderId: draft.user.stakeholderId }
      : {}),
    ...(draft.startDate ? { startAtUtc: utcDayStart(draft.startDate) } : {}),
    tenantId: draft.tenant.id,
  };
  const owner =
    draft.ownerType === "Stakeholder" ? draft.user?.name : draft.tenant.name;
  return {
    intent: {
      request,
      summary: allocationSummary(draft, plans),
      title: `Allocate ${plan?.name ?? "the plan"} to ${owner ?? "the owner"}`,
    },
    kind: "confirm",
  };
}

/** Switching owner type clears the user so a hidden choice is never sent. */
export function changeOwnerType(
  draft: AllocationDraft,
  ownerType: AdminBillingAccountOwnerType,
): AllocationDraft {
  return ownerType === draft.ownerType
    ? draft
    : { ...draft, ownerType, user: null };
}

/** Changing the tenant clears a user picked from the previous tenant. */
export function changeTenant(
  draft: AllocationDraft,
  tenant: AllocationTenant | null,
): AllocationDraft {
  return tenant?.id === draft.tenant?.id
    ? { ...draft, tenant }
    : { ...draft, tenant, user: null };
}

/**
 * Changing the plan keeps the interval only when the new plan offers it; a
 * plan with a single interval selects it.
 */
export function changePlan(
  draft: AllocationDraft,
  planId: string,
  plans: readonly AllocationPlan[],
): AllocationDraft {
  const intervals = plans.find((plan) => plan.id === planId)?.intervals ?? [];
  const billingInterval = intervals.includes(draft.billingInterval)
    ? draft.billingInterval
    : intervals.length === 1
      ? intervals[0]!
      : "";
  return { ...draft, billingInterval, planId };
}

export type AllocationSummaryRow = Readonly<{ label: string; value: string }>;

export const NOT_CHOSEN = "Not chosen";

/**
 * What will be requested. Unchosen values say so; when no end date is
 * given the backend sets it, and it is never calculated here.
 */
export function allocationSummary(
  draft: AllocationDraft,
  plans: readonly AllocationPlan[],
): AllocationSummaryRow[] {
  const plan = plans.find((candidate) => candidate.id === draft.planId);
  const owner =
    draft.ownerType === "Tenant"
      ? draft.tenant?.name
      : draft.user
        ? `${draft.user.name} · ${draft.user.email}`
        : undefined;
  return [
    {
      label: "Owner",
      value: owner
        ? `${owner} (${ownerTypeLabel(draft.ownerType)})`
        : NOT_CHOSEN,
    },
    { label: "Tenant", value: draft.tenant?.name ?? NOT_CHOSEN },
    { label: "Plan", value: plan?.name ?? NOT_CHOSEN },
    {
      label: "Billing interval",
      value: draft.billingInterval
        ? intervalLabel(draft.billingInterval)
        : NOT_CHOSEN,
    },
    {
      label: "Starts",
      value:
        draft.startDate && isIsoDate(draft.startDate)
          ? `${draft.startDate} 00:00 UTC (scheduled)`
          : "Immediately when confirmed",
    },
    {
      label: "Ends",
      value:
        draft.endDate && isIsoDate(draft.endDate)
          ? `${draft.endDate} 00:00 UTC`
          : "After one billing interval (set by the backend)",
    },
    { label: "Source", value: "Administrative allocation" },
    { label: "Auto-renew", value: "Off · allocations never renew" },
    { label: "Payment", value: "None · complimentary, no charge" },
    { label: "Reason", value: draft.reason.trim() || NOT_CHOSEN },
  ];
}

/* ------------------------------------------------------------------------ */
/* Idempotency                                                               */
/* ------------------------------------------------------------------------ */

/** One logical allocation: its exact request and its idempotency key. */
export type AllocationAttempt = Readonly<{
  fingerprint: string;
  idempotencyKey: string;
}>;

/** Stable text for a request body (fields in a fixed order). */
export function allocationFingerprint(request: AllocationRequestBody): string {
  return JSON.stringify(
    Object.keys(request)
      .sort()
      .map((key) => [key, request[key as keyof AllocationRequestBody]]),
  );
}

/**
 * Reuses the previous key when the confirmed request is unchanged (an
 * explicit retry after a network or verification failure, or a repeated
 * confirmation), so the backend replays instead of allocating twice. Any
 * material change is a new logical allocation with a new key.
 */
export function nextAllocationAttempt(
  previous: AllocationAttempt | null,
  request: AllocationRequestBody,
  createKey: () => string,
): AllocationAttempt {
  const fingerprint = allocationFingerprint(request);
  return previous?.fingerprint === fingerprint
    ? previous
    : { fingerprint, idempotencyKey: createKey() };
}

/* ------------------------------------------------------------------------ */
/* Failures                                                                  */
/* ------------------------------------------------------------------------ */

export type AllocationFailure = Readonly<{
  message: string;
  /** Backend validation errors exist; place them with `applyBackendValidation`. */
  invalidFields: boolean;
  /** Keep the verification dialog open for a new code (draft unchanged). */
  verifyAgain: boolean;
  /** The plan or owner may have changed: re-read the plans. */
  reloadChoices: boolean;
}>;

/** Draft fields that can carry a backend validation error. */
export const ALLOCATION_FORM_FIELDS = [
  "billingInterval",
  "endDate",
  "planId",
  "reason",
  "startDate",
  "tenant",
  "user",
] as const satisfies readonly AllocationField[];

/** Backend request field names that differ from the draft's. */
export const ALLOCATION_BACKEND_ALIASES: Readonly<
  Record<string, AllocationField>
> = {
  EndAtUtc: "endDate",
  StakeholderId: "user",
  StartAtUtc: "startDate",
  TenantId: "tenant",
};

/*
 * Allocation rejections carry stable problem codes; each names one cause.
 * The status messages stay as the fallback for a code this screen does not
 * know (codes are additive), and each names every cause its status covers.
 */
const CODE_MESSAGES: Readonly<Record<string, string>> = {
  billing_account_owner_not_found:
    "The selected owner no longer exists. Choose the owner again.",
  concurrency_conflict:
    "The owner's subscriptions changed while you were allocating. Check them, then try again.",
  idempotency_key_reused:
    "This request conflicts with an earlier allocation with different details. Start a new allocation.",
  owner_tenant_mismatch:
    "The selected user does not belong to the selected tenant. Choose the owner again.",
  stakeholder_not_found:
    "The selected user no longer exists. Choose the owner again.",
  subscription_entitlement_conflict:
    "The owner already has a subscription for an overlapping period. Check the owner's subscriptions before trying again.",
  subscription_plan_inactive:
    "The plan is no longer active. Choose an active plan.",
  subscription_plan_not_found:
    "The plan no longer exists. Choose another plan.",
};

const STATUS_MESSAGES: Readonly<Record<number, string>> = {
  403: "Your administrator role can't allocate subscriptions.",
  404: "The plan or the selected owner no longer exists. Check your choices and try again.",
  409: "The owner already has a subscription for an overlapping period, or this request conflicts with an earlier allocation. Check the owner's subscriptions before trying again.",
  422: "The plan is no longer active, or the user does not belong to the selected tenant. Check the plan and owner, then try again.",
};

const AMBIGUOUS_MESSAGE =
  "The allocation may not have completed. Enter a new code to try again: the same request is resent and is never allocated twice.";

/** Safe, actionable feedback for a rejected allocation. */
export function describeAllocationFailure(error: unknown): AllocationFailure {
  const base = describeAdminActionFailure(error);
  const invalidFields =
    isApiError(error) &&
    error.status === 400 &&
    Object.keys(error.validationErrors).length > 0;
  const verifyAgain =
    isStepUpFailure(base.category) ||
    base.category === "temporary" ||
    base.category === "authentication" ||
    base.category === "unexpected";
  const status = isApiError(error) ? error.status : undefined;
  const code = isApiError(error) ? error.code : undefined;
  const statusMessage = isStepUpFailure(base.category)
    ? undefined
    : ((code ? CODE_MESSAGES[code] : undefined) ??
      (status ? STATUS_MESSAGES[status] : undefined));
  return {
    invalidFields,
    message:
      base.category === "temporary"
        ? AMBIGUOUS_MESSAGE
        : invalidFields
          ? "Some details were not accepted. Check the highlighted fields."
          : (statusMessage ?? base.message),
    reloadChoices: status === 404 || status === 422,
    verifyAgain,
  };
}

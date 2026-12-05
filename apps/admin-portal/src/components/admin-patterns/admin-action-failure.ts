import { isApiError } from "@template/api-client";

/*
 * Safe feedback for a failed privileged admin action (lock a user, cancel a
 * subscription, …). Categories come from the normalized `ApiError.kind`,
 * refined by the backend's stable problem codes: step-up MFA codes
 * (`AuthenticationErrorCodes`) pick the category, and feature codes pick a
 * more precise message. Raw backend messages and exceptions are never
 * shown; an unknown code falls back to the status category. A step-up failure is not a permission failure: a 403 with an
 * MFA code means "verify again", not "your role can't do this".
 */

export type AdminActionFailureCategory =
  /** 401: the session or the fresh authenticator check was not accepted. */
  | "authentication"
  /** The authenticator code was wrong or already used. */
  | "stepUpCode"
  /** The single-use proof expired, was consumed or did not match. */
  | "stepUpProof"
  /** The administrator has not enrolled an authenticator yet. */
  | "stepUpEnrollment"
  /** Too many authenticator attempts. */
  | "stepUpRateLimited"
  /** Repeated wrong codes temporarily locked the administrator's account. */
  | "stepUpLocked"
  /** 403: the administrator's role does not allow the action. */
  | "permission"
  /** A safeguard refused the change (own account, last administrator). */
  | "protected"
  /** 409/423 or 404: the record changed or no longer allows the action. */
  | "conflict"
  /** 400/422: the backend rejected the submitted input. */
  | "invalid"
  /** Network, timeout, rate limit or 5xx: retrying may succeed. */
  | "temporary"
  | "unexpected";

export type AdminActionFailure = Readonly<{
  category: AdminActionFailureCategory;
  message: string;
}>;

/** Where an administrator enrolls an authenticator (CAF-FE-019). */
export const ADMIN_SECURITY_HREF = "/security";

export const STEP_UP_ENROLLMENT_MESSAGE =
  "Set up an authenticator app on your Account security page before making this change.";

const FAILURE_MESSAGES: Readonly<Record<AdminActionFailureCategory, string>> = {
  authentication:
    "Your session or authenticator check was not accepted. Check the code and try again, or sign in again.",
  stepUpCode:
    "That authenticator code wasn't accepted. Enter a new code from your authenticator app.",
  stepUpEnrollment: STEP_UP_ENROLLMENT_MESSAGE,
  stepUpLocked:
    "Too many incorrect authenticator codes. Your account is temporarily locked; try again later.",
  stepUpProof:
    "Your authenticator check expired or was already used. Enter a new code and confirm again.",
  stepUpRateLimited:
    "Too many authenticator attempts. Wait a moment, then try again.",
  conflict:
    "This record changed and no longer allows the action. Reload it to see its current state.",
  invalid: "The request was not accepted. Check the details and try again.",
  permission: "Your administrator role doesn't allow this action.",
  protected:
    "This change isn't allowed because it would remove required administrator access.",
  temporary:
    "The service couldn't complete the action right now. Try again in a moment.",
  unexpected:
    "The action couldn't be completed. Check the record's current state, then try again.",
};

const STEP_UP_CODES: Readonly<Record<string, AdminActionFailureCategory>> = {
  // Step-up verification answers 403 `account_locked` after repeated wrong
  // codes: it is the administrator's lockout, not a role failure.
  account_locked: "stepUpLocked",
  mfa_enrollment_required: "stepUpEnrollment",
  mfa_operation_mismatch: "stepUpProof",
  mfa_proof_consumed: "stepUpProof",
  mfa_proof_expired: "stepUpProof",
  mfa_proof_invalid: "stepUpProof",
  mfa_verification_failed: "stepUpCode",
  mfa_verification_rate_limited: "stepUpRateLimited",
  mfa_verification_required: "stepUpCode",
};

/** Feature codes whose cause the category copy would misdescribe. */
const CODE_FAILURES: Readonly<Record<string, AdminActionFailure>> = {
  admin_self_protection: {
    category: "protected",
    message:
      "You can't make this change to your own account. Ask another administrator.",
  },
  concurrency_conflict: {
    category: "conflict",
    message:
      "This record was changed by someone else. Reload it to see its current state, then try again.",
  },
  invalid_subscription_state: {
    category: "conflict",
    message:
      "The subscription's current state doesn't allow this action. Reload it to see its current state.",
  },
  last_administrator: {
    category: "protected",
    message:
      "At least one administrator must remain. Give another account the Administrator role first.",
  },
  purchase_fulfillment_not_blocked: {
    category: "conflict",
    message:
      "This purchase is no longer blocked, so there is nothing to retry. Reload it to see its current state.",
  },
  purchase_payment_not_succeeded: {
    category: "conflict",
    message:
      "The purchase's payment has not succeeded, so it can't be fulfilled yet.",
  },
  subscription_not_found: {
    category: "conflict",
    message: "This subscription no longer exists. Return to the list.",
  },
  subscription_plan_not_found: {
    category: "conflict",
    message: "This plan no longer exists. Return to the plan list.",
  },
  unknown_role: {
    category: "invalid",
    message:
      "That role is not recognized. Reload the page and choose a role from the list.",
  },
};

/** True when a failure needs a new authenticator code (not a new reason). */
export function isStepUpFailure(category: AdminActionFailureCategory) {
  return category.startsWith("stepUp");
}

function categoryFor(error: unknown): AdminActionFailureCategory {
  if (!isApiError(error)) {
    return "unexpected";
  }
  const stepUp = error.code ? STEP_UP_CODES[error.code] : undefined;
  if (stepUp) {
    return stepUp;
  }
  switch (error.kind) {
    case "unauthorized":
      return "authentication";
    case "forbidden":
      return "permission";
    case "conflict":
    case "locked":
    case "not-found":
      return "conflict";
    case "validation":
      return "invalid";
    case "network":
    case "rate-limited":
    case "server":
    case "timeout":
      return "temporary";
    default:
      return "unexpected";
  }
}

/** Classifies a rejected action with fixed, safe copy. */
export function describeAdminActionFailure(error: unknown): AdminActionFailure {
  const byCode =
    isApiError(error) && error.code ? CODE_FAILURES[error.code] : undefined;
  if (byCode) return byCode;
  const category = categoryFor(error);
  return { category, message: FAILURE_MESSAGES[category] };
}

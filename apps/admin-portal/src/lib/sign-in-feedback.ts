import { safeSignInError } from "./sign-in";

/**
 * Titled admin sign-in feedback (design `AuthStates`). The title and tone
 * follow the BFF status; the body is the existing safe copy. No attempt
 * counts or lockout durations: the backend does not return them.
 */
export type SignInFeedback = Readonly<{
  message: string;
  title: string;
  variant: "error" | "warning";
}>;

export function signInFeedback(status: number): SignInFeedback {
  const message = safeSignInError(status);
  if (status === 401) {
    return { message, title: "Incorrect email or password", variant: "error" };
  }
  if (status === 403) {
    return { message, title: "Access denied", variant: "error" };
  }
  if (status === 423) {
    return { message, title: "Account locked", variant: "error" };
  }
  if (status === 429) {
    return { message, title: "Too many requests", variant: "warning" };
  }
  return { message, title: "Sign-in unavailable", variant: "error" };
}

/**
 * Why the portal itself ended a session, carried to sign-in as `?notice=`.
 * `admin_access_revoked`: the backend reported the account is no longer
 * eligible for the Admin Portal (`isAdminPortalEligible: false`).
 */
export type SignInNoticeReason = "admin_access_revoked";

const SIGN_IN_PATH = "/sign-in";
const NOTICE_PARAMETER = "notice";

const signInNotices: Readonly<Record<SignInNoticeReason, SignInFeedback>> = {
  admin_access_revoked: {
    message:
      "Your account no longer has administrative access, so you have been signed out. Contact an administrator if you think this is a mistake.",
    title: "Admin access removed",
    variant: "warning",
  },
};

/** The sign-in path, with the notice to show when the portal ended a session. */
export function signInPathWithNotice(reason?: SignInNoticeReason): string {
  return reason
    ? `${SIGN_IN_PATH}?${NOTICE_PARAMETER}=${encodeURIComponent(reason)}`
    : SIGN_IN_PATH;
}

/** The notice for a `?notice=` value; unknown values show nothing. */
export function signInNotice(value: unknown): SignInFeedback | undefined {
  return typeof value === "string" && Object.hasOwn(signInNotices, value)
    ? signInNotices[value as SignInNoticeReason]
    : undefined;
}

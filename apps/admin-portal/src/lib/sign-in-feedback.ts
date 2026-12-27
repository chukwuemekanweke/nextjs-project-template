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
 * `sign_out_unconfirmed`: the BFF logout failed, so the HttpOnly session
 * cookies may still be set; the page's private data was still cleared.
 */
export type SignInNoticeReason =
  | "admin_access_revoked"
  | "sign_out_unconfirmed"
  | "backend_unconfirmed"
  | "admin_revoked_backend_unconfirmed"
  | "admin_revoked_logout_unconfirmed";

const SIGN_IN_PATH = "/sign-in";
const NOTICE_PARAMETER = "notice";

const signInNotices: Readonly<Record<SignInNoticeReason, SignInFeedback>> = {
  admin_revoked_backend_unconfirmed: {
    title: "Admin access removed",
    message:
      "This browser cleared its session cookies, but we couldn’t confirm that the server ended your session. Contact an administrator.",
    variant: "warning",
  },
  admin_revoked_logout_unconfirmed: {
    title: "Admin access removed",
    message:
      "We couldn’t confirm sign-out. Your browser may still hold session cookies and the server session may still be active. Contact an administrator.",
    variant: "warning",
  },
  backend_unconfirmed: {
    title: "Sign-out not confirmed",
    message:
      "This browser cleared its session cookies, but we couldn’t confirm that the server ended your session.",
    variant: "warning",
  },
  admin_access_revoked: {
    message:
      "Your account no longer has administrative access, so you have been signed out. Contact an administrator if you think this is a mistake.",
    title: "Admin access removed",
    variant: "warning",
  },
  sign_out_unconfirmed: {
    message:
      "We couldn't confirm that you were signed out, so this browser may still hold your session. Data was cleared from this page. Sign in and sign out again.",
    title: "Sign-out not confirmed",
    variant: "warning",
  },
};

/**
 * The sign-in path, with the notice to show when the portal ended a session.
 * `signInHref` (a same-origin sign-in path, for example one carrying
 * `returnTo`) keeps its own query parameters.
 */
export function signInPathWithNotice(
  reason?: SignInNoticeReason,
  signInHref: string = SIGN_IN_PATH,
): string {
  const base = "http://portal.local";
  let url = new URL(signInHref, base);
  if (url.origin !== base || url.pathname !== SIGN_IN_PATH) {
    url = new URL(SIGN_IN_PATH, base);
  }
  if (reason) url.searchParams.set(NOTICE_PARAMETER, reason);
  return `${url.pathname}${url.search}`;
}

/** The notice for a `?notice=` value; unknown values show nothing. */
export function signInNotice(value: unknown): SignInFeedback | undefined {
  return typeof value === "string" && Object.hasOwn(signInNotices, value)
    ? signInNotices[value as SignInNoticeReason]
    : undefined;
}

import { isApiError } from "@template/api-client";

/*
 * Admin copy for authenticator enrollment (CAF-FE-019). The setup steps,
 * dialog and recovery-codes panel are shared with the User Portal
 * (`@template/auth-ui`); only safe, admin-specific messages live here.
 */

/** Safe copy for a failed setup or verification (never backend text). */
export function enrollmentFailureMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.status === 400 || error.status === 401) {
      return "That code wasn't accepted. Enter the current code from your authenticator app.";
    }
    if (error.status === 409) {
      return "An authenticator is already set up for this account. Reload the page to see its status.";
    }
    if (error.status === 423) return "This account is temporarily locked.";
    if (error.status === 429) return "Too many attempts. Try again later.";
  }
  return "Two-factor settings couldn't be updated. Try again.";
}

export function enrollmentStatusError(error: unknown): string {
  if (isApiError(error) && error.status === 403) {
    return "Your session can't read two-factor settings. Sign out and sign in again.";
  }
  return "Two-factor settings couldn't be loaded. Refresh and try again.";
}

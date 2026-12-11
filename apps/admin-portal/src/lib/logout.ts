import {
  signInPathWithNotice,
  type SignInNoticeReason,
} from "./sign-in-feedback";

const SESSION_PATH = "/api/auth/session";

export interface PortalLogoutOptions {
  cancelPrivateRequests: () => Promise<unknown>;
  clearPrivateData: () => void;
  fetch?: typeof globalThis.fetch;
  /** Why the portal ended the session, shown on the sign-in page. */
  reason?: SignInNoticeReason;
  redirect?: (href: string) => void;
}

let activeLogout: Promise<void> | undefined;

/**
 * Ends the portal session: cancels private reads, logs out through the BFF
 * (which clears the session cookies), clears cached private data and opens
 * sign-in. Concurrent calls (a sign-out click while the shell is ending a
 * revoked session) share one logout request and one redirect.
 */
export function logoutPortalSession(
  options: PortalLogoutOptions,
): Promise<void> {
  activeLogout ??= performLogout(options).finally(() => {
    activeLogout = undefined;
  });
  return activeLogout;
}

async function performLogout({
  cancelPrivateRequests,
  clearPrivateData,
  fetch: suppliedFetch = globalThis.fetch.bind(globalThis),
  reason,
  redirect = (href) => window.location.assign(href),
}: PortalLogoutOptions): Promise<void> {
  try {
    await cancelPrivateRequests();
  } catch {
    // Continue with logout even when an active query cannot be cancelled.
  }

  try {
    await suppliedFetch(SESSION_PATH, {
      credentials: "same-origin",
      method: "DELETE",
    });
  } catch {
    // Cookie cleanup and navigation must not depend on backend availability.
  }

  try {
    clearPrivateData();
  } finally {
    redirect(signInPathWithNotice(reason));
  }
}

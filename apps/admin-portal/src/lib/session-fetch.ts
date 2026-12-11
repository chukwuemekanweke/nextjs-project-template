"use client";

import {
  createBffSessionFetch,
  isSessionAuthenticationFailure,
  isSessionRevocation,
  type BrowserLocation,
} from "@template/api-client/browser";

const AUTHENTICATION_PATH_PREFIX = "/api/auth/";
const SESSION_PATH = "/api/auth/session";
const SIGN_IN_PATH = "/sign-in";
const ADMIN_API_PATH_PREFIX = "/api/v1/admin/";
const SAFE_METHODS = new Set(["GET", "HEAD"]);

export interface PortalSessionFetchOptions {
  fetch?: typeof globalThis.fetch;
  getLocation?: () => BrowserLocation;
  onSessionRefreshed?: () => void;
  redirect?: (href: string) => void;
}

const sessionRefreshListeners = new Set<() => void>();

/**
 * Subscribes to browser session refreshes made by `sessionFetch`, for
 * revalidating session-derived reads (the shell's current permissions).
 * Returns the unsubscribe function.
 */
export function onSessionRefreshed(listener: () => void): () => void {
  sessionRefreshListeners.add(listener);
  return () => {
    sessionRefreshListeners.delete(listener);
  };
}

function notifySessionRefreshed() {
  for (const listener of sessionRefreshListeners) {
    try {
      listener();
    } catch {
      // One listener must not stop the others.
    }
  }
}

export function createPortalSessionFetch(
  options: PortalSessionFetchOptions = {},
): typeof globalThis.fetch {
  const {
    fetch = globalThis.fetch.bind(globalThis),
    getLocation = () => window.location,
    onSessionRefreshed: refreshed = notifySessionRefreshed,
    redirect = (href) => window.location.assign(href),
  } = options;
  return createBffSessionFetch({
    authenticationPathPrefix: AUTHENTICATION_PATH_PREFIX,
    fetch,
    getLocation,
    redirect,
    sessionPath: SESSION_PATH,
    signInPath: SIGN_IN_PATH,
    // Only `authentication_required` / `invalid_access_token` (or an uncoded
    // 401) mean the session expired; a coded 401 such as
    // `mfa_verification_failed` is a domain answer and is never replayed.
    shouldRefreshResponse: isSessionAuthenticationFailure,
    // A `403 session_inactive` (revoked or ended session) cannot be
    // refreshed: the session expires once, without retrying. Any other 403
    // is a permission answer for the caller and never signs out.
    shouldExpireResponse: isSessionRevocation,
    onSessionRefreshed: refreshed,
    shouldRetryRequest: (input, init) => !isPrivilegedMutation(input, init),
  });
}

/**
 * Every admin write carries a fresh step-up code (CAF-FE-019). After a
 * session refresh it is never resent automatically: the administrator
 * confirms again with a new code.
 */
function isPrivilegedMutation(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
): boolean {
  const method = (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();
  if (SAFE_METHODS.has(method)) return false;
  try {
    const url = input instanceof Request ? input.url : input.toString();
    return new URL(url, "http://bff.local").pathname.startsWith(
      ADMIN_API_PATH_PREFIX,
    );
  } catch {
    return true;
  }
}

export const sessionFetch = createPortalSessionFetch();

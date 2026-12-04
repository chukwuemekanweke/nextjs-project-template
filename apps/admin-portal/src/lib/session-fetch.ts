"use client";

import {
  createBffSessionFetch,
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
  redirect?: (href: string) => void;
}

export function createPortalSessionFetch(
  options: PortalSessionFetchOptions = {},
): typeof globalThis.fetch {
  const {
    fetch = globalThis.fetch.bind(globalThis),
    getLocation = () => window.location,
    redirect = (href) => window.location.assign(href),
  } = options;
  return createBffSessionFetch({
    authenticationPathPrefix: AUTHENTICATION_PATH_PREFIX,
    fetch,
    getLocation,
    redirect,
    sessionPath: SESSION_PATH,
    signInPath: SIGN_IN_PATH,
    shouldRefreshResponse: isSessionAuthenticationFailure,
    shouldRetryRequest: (input, init) => !isPrivilegedMutation(input, init),
  });
}

/**
 * Only a 401 without a stable error `code` means the session expired. A
 * coded 401 (for example `mfa_verification_failed` from step-up
 * verification) is a domain answer: refreshing and resending would replay
 * the authenticator code and end the session.
 */
async function isSessionAuthenticationFailure(
  response: Response,
): Promise<boolean> {
  try {
    const payload = (await response.json()) as { code?: unknown };
    return typeof payload.code !== "string";
  } catch {
    return true;
  }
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

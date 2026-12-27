"use client";

import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import {
  createBffSession,
  isSessionAuthenticationFailure,
  isSessionRevocation,
  type BrowserLocation,
} from "@template/api-client/browser";
import {
  logoutPortalSession,
  resetPortalSessionTermination,
  type PortalLogoutOptions,
} from "./logout";

const AUTHENTICATION_PATH_PREFIX = "/api/auth/";
const SESSION_PATH = "/api/auth/session";
const SIGN_IN_PATH = "/sign-in";
const ADMIN_API_PATH_PREFIX = "/api/v1/admin/";
const SAFE_METHODS = new Set(["GET", "HEAD"]);
const COORDINATION_SCOPE = "admin-portal";

export interface PortalSessionFetchOptions {
  fetch?: typeof globalThis.fetch;
  getLocation?: () => BrowserLocation;
  onSessionRefreshed?: () => void;
  redirect?: (href: string) => void;
}

export type PortalTerminationOptions = Pick<
  PortalLogoutOptions,
  "cancelPrivateRequests" | "clearPrivateData" | "reason"
>;

export interface PortalSession {
  fetch: typeof globalThis.fetch;
  /**
   * Ends the session through the shared `logoutPortalSession` workflow,
   * coordinated with this transport's refreshes. Every trigger (sign-out,
   * eligibility revoked, and the transport's own expiry) goes through it.
   */
  terminate: (options?: PortalTerminationOptions) => Promise<void>;
  /** Clears termination state once a new session is authenticated. */
  resume: () => void;
  authenticate: <T>(operation: () => Promise<T>) => Promise<T>;
  protectContinuation: () => void;
}

const sessionRefreshListeners = new Set<() => void>();

/**
 * Subscribes to browser session refreshes made by `sessionFetch`, for
 * revalidating session-derived reads (the shell's current permissions).
 * Not called for a refresh that completes after termination began.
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

export function createPortalSession(
  options: PortalSessionFetchOptions = {},
): PortalSession {
  const {
    fetch = globalThis.fetch.bind(globalThis),
    getLocation = () => window.location,
    onSessionRefreshed: refreshed = notifySessionRefreshed,
    redirect = (href) => window.location.assign(href),
  } = options;

  const terminate = (
    termination: PortalTerminationOptions & { signInDestination?: string } = {},
  ) =>
    logoutPortalSession({
      ...termination,
      beginTermination: () => session.beginTermination(),
      coordinateLogout: session.coordinateLogout,
      ownsTermination: session.ownsTermination,
      fetch,
      redirect,
    });

  const session = createBffSession({
    authenticationPathPrefix: AUTHENTICATION_PATH_PREFIX,
    coordinationScope: COORDINATION_SCOPE,
    fetch,
    getLocation,
    redirect,
    sessionPath: SESSION_PATH,
    signInPath: SIGN_IN_PATH,
    // Only `authentication_required` / `invalid_access_token` (or an uncoded
    // 401) mean the session expired; a coded 401 such as
    // `mfa_verification_failed` is a domain answer and is never replayed.
    shouldRefreshResponse: isSessionAuthenticationFailure,
    // A `403 session_inactive` (revoked or ended session), on the first
    // answer or the replay, cannot be refreshed: the session expires once.
    // Any other 403 is a permission answer for the caller and never signs out.
    shouldExpireResponse: isSessionRevocation,
    // Expiry joins the one portal termination workflow, keeping `returnTo`.
    onSessionExpired: (signInDestination) => terminate({ signInDestination }),
    onLifecycleReplaced: () => {
      if (getLocation().pathname === SIGN_IN_PATH) {
        session.adopt();
        resetPortalSessionTermination();
        return;
      }
      void logoutPortalSession({ replacement: true, redirect });
    },
    onRemoteTermination: (signInDestination) => {
      if (getLocation().pathname === SIGN_IN_PATH) return;
      return logoutPortalSession({
        coordinateLogout: session.coordinateLogout,
        ownsTermination: session.ownsTermination,
        fetch,
        redirect,
        signInDestination,
        skipBffLogout: true,
      });
    },
    onSessionRefreshed: refreshed,
    shouldRetryRequest: (input, init) => !isPrivilegedMutation(input, init),
  });

  if (
    typeof window !== "undefined" &&
    getLocation().pathname !== SIGN_IN_PATH
  ) {
    session.reconcile();
  }
  return {
    protectContinuation: session.protectContinuation,
    fetch: session.fetch,
    authenticate: session.authenticate,
    resume() {
      session.resume();
      resetPortalSessionTermination();
    },
    terminate,
  };
}

export function createPortalSessionFetch(
  options: PortalSessionFetchOptions = {},
): typeof globalThis.fetch {
  return createPortalSession(options).fetch;
}

/**
 * Preserve the admin-prefix write guard and cover step-up writes on other
 * routes. The administrator must confirm again with a new code after refresh.
 */
function isPrivilegedMutation(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
): boolean {
  const method = (
    init?.method ?? (input instanceof Request ? input.method : "GET")
  ).toUpperCase();
  if (SAFE_METHODS.has(method)) return false;
  const headers = new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  );
  if (headers.has(ADMIN_STEP_UP_CODE_HEADER)) return true;
  try {
    const url = input instanceof Request ? input.url : input.toString();
    return new URL(url, "http://bff.local").pathname.startsWith(
      ADMIN_API_PATH_PREFIX,
    );
  } catch {
    return true;
  }
}

const portalSession = createPortalSession();

export const sessionFetch = portalSession.fetch;
/** Sign-out and eligibility revocation: see `PortalSession.terminate`. */
export const terminatePortalSession = portalSession.terminate;
/** After sign-in: see `PortalSession.resume`. */
export const resumePortalSession = portalSession.resume;
export const coordinateAuthentication = portalSession.authenticate;
export const protectAuthenticationContinuation =
  portalSession.protectContinuation;

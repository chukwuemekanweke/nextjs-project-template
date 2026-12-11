import {
  createRefreshCoordinator,
  type RefreshCoordinator,
} from "./refresh-coordinated-fetch";

export type BrowserLocation = Pick<
  Location,
  "hash" | "origin" | "pathname" | "search"
>;

export interface BffSessionFetchOptions {
  authenticationPathPrefix: string;
  fetch: typeof globalThis.fetch;
  getLocation: () => BrowserLocation;
  redirect: (href: string) => void;
  sessionPath: string;
  signInPath: string;
  shouldRefreshResponse?: (response: Response) => Promise<boolean> | boolean;
  /** See `RefreshCoordinatedFetchOptions.shouldExpireResponse`. */
  shouldExpireResponse?: (response: Response) => Promise<boolean> | boolean;
  /**
   * Called after the browser refreshes the session (not after the proxy's
   * server-side refresh), so callers can revalidate session-derived reads
   * such as the caller's current permissions. Never called for a refresh
   * that completes after termination began.
   */
  onSessionRefreshed?: () => void;
  /**
   * Replaces the default expiry (BFF logout, then a redirect to sign-in) so
   * an application can run its own single termination workflow. Receives the
   * sign-in destination with the current location as `returnTo`. Called once,
   * as termination begins; it must await `BffSession.beginTermination()`
   * before its BFF logout so cookie cleanup follows any refresh in flight.
   */
  onSessionExpired?: (signInDestination: string) => Promise<void> | void;
  shouldRetryRequest?: (
    input: RequestInfo | URL,
    init: RequestInit | undefined,
  ) => boolean;
}

export type BffSession = RefreshCoordinator;

export function createBffSessionFetch(
  options: BffSessionFetchOptions,
): typeof globalThis.fetch {
  return createBffSession(options).fetch;
}

/**
 * The BFF session transport plus its termination handle, for applications
 * that end sessions through their own workflow (`onSessionExpired`).
 */
export function createBffSession({
  authenticationPathPrefix,
  fetch,
  getLocation,
  redirect,
  sessionPath,
  signInPath,
  shouldRefreshResponse,
  shouldExpireResponse,
  onSessionRefreshed,
  onSessionExpired,
  shouldRetryRequest,
}: BffSessionFetchOptions): BffSession {
  const refreshPath = `${sessionPath}/refresh`;

  async function refreshSession(): Promise<boolean> {
    try {
      const response = await fetch(refreshPath, {
        credentials: "same-origin",
        method: "POST",
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async function expireSession(): Promise<void> {
    const signInDestination = getSignInDestination(getLocation(), signInPath);
    if (onSessionExpired) {
      await onSessionExpired(signInDestination);
      return;
    }
    // Clear cookies only after a refresh in flight has delivered its own.
    await session.beginTermination();
    try {
      await fetch(sessionPath, {
        credentials: "same-origin",
        method: "DELETE",
      });
    } catch {
      // Redirect even when the best-effort backend logout is unavailable.
    }
    redirect(signInDestination);
  }

  function shouldRefresh(input: RequestInfo | URL): boolean {
    const location = getLocation();
    const url = resolveRequestUrl(input, location.origin);
    return (
      url?.origin === location.origin &&
      !url.pathname.startsWith(authenticationPathPrefix) &&
      url.pathname !== signInPath
    );
  }

  const session = createRefreshCoordinator({
    fetch,
    onSessionExpired: expireSession,
    onSessionRefreshed,
    refreshSession,
    shouldRefreshResponse,
    shouldExpireResponse,
    shouldRefreshRequest: shouldRefresh,
    shouldRetryRequest,
  });
  return session;
}

function resolveRequestUrl(
  input: RequestInfo | URL,
  origin: string,
): URL | undefined {
  try {
    const value = input instanceof Request ? input.url : input.toString();
    return new URL(value, origin);
  } catch {
    return undefined;
  }
}

function getSignInDestination(
  location: BrowserLocation,
  signInPath: string,
): string {
  if (location.pathname === signInPath) {
    return signInPath;
  }
  const returnTo = `${location.pathname}${location.search}${location.hash}`;
  return `${signInPath}?returnTo=${encodeURIComponent(returnTo)}`;
}

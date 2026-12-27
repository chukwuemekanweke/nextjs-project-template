import type {
  SessionLifecycleCoordinator,
  SessionLifecycleSnapshot,
} from "./session-lifecycle-coordination";

export interface RefreshCoordinatedFetchOptions {
  coordination?: SessionLifecycleCoordinator;
  fetch?: typeof globalThis.fetch;
  /**
   * Ends the session. Called once, synchronously when termination begins
   * (the coordinator has already stopped refreshing and replaying), so an
   * implementation can stop its own work at once. Anything that clears the
   * session cookies must first await `beginTermination()`, which settles
   * after any refresh already in flight.
   */
  onSessionExpired: () => Promise<void> | void;
  /** Local cleanup/navigation for a termination announced by another tab. */
  onRemoteTermination?: () => Promise<void> | void;
  /**
   * Called after a successful browser refresh, unless termination began
   * while it was in flight, so callers can revalidate session-derived reads.
   */
  onSessionRefreshed?: () => void;
  refreshSession: () => Promise<boolean>;
  shouldRefreshResponse?: (response: Response) => Promise<boolean> | boolean;
  /**
   * Whether a 403 response means the session itself has ended (for example
   * the backend's `session_inactive`). Such a session cannot be refreshed,
   * so it expires at once (once, however many requests see it) and the
   * response is returned unchanged. Only called for 403 responses (initial
   * or retried) to requests that `shouldRefreshRequest` accepts; an ordinary
   * permission 403 must return `false` and is never refreshed, retried or
   * signed out.
   */
  shouldExpireResponse?: (response: Response) => Promise<boolean> | boolean;
  shouldRefreshRequest: (
    input: RequestInfo | URL,
    init: RequestInit | undefined,
  ) => boolean;
  /**
   * Whether a refreshed session may resend the request. Return `false` for
   * requests that must never be replayed automatically (for example a
   * privileged mutation carrying a single-use authenticator code): the
   * session is still refreshed, and the original 401 is returned so the
   * caller can start a new, explicit attempt.
   */
  shouldRetryRequest?: (
    input: RequestInfo | URL,
    init: RequestInit | undefined,
  ) => boolean;
}

export interface RefreshCoordinator {
  fetch: typeof globalThis.fetch;
  /**
   * Marks the session as terminating: no refresh starts and no request is
   * replayed from now on, and a refresh still in flight cannot reactivate
   * the session or notify `onSessionRefreshed`. Resolves once that refresh
   * has settled (its response, which may set cookies, has arrived), so
   * cookie cleanup can follow it. Idempotent; never rejects.
   */
  beginTermination: () => Promise<void>;
  isTerminating: () => boolean;
  /** Clears termination for a newly authenticated session (after sign-in). */
  resume: () => void;
}

type ResponseClass = "pass" | "revoked" | "unauthenticated";

export function createRefreshCoordinator({
  coordination,
  fetch: suppliedFetch = globalThis.fetch.bind(globalThis),
  onSessionExpired: expireSession,
  onRemoteTermination,
  onSessionRefreshed,
  refreshSession,
  shouldRefreshResponse = () => true,
  shouldExpireResponse = () => false,
  shouldRefreshRequest: shouldRefresh,
  shouldRetryRequest = () => true,
}: RefreshCoordinatedFetchOptions): RefreshCoordinator {
  // Termination takes precedence over refresh: once `terminating` is set it
  // stays set (until `resume`), every await below rechecks it, and a refresh
  // that completes afterwards neither bumps the version nor notifies.
  let terminating = false;
  let activeRefresh: Promise<boolean> | undefined;
  let activeExpiration: Promise<void> | undefined;
  let sessionVersion = 0;

  const isCurrent = (snapshot?: SessionLifecycleSnapshot) =>
    !snapshot || coordination?.isCurrent(snapshot) !== false;

  async function performRefresh(
    lifecycle?: SessionLifecycleSnapshot,
  ): Promise<boolean> {
    let refreshSucceeded: boolean;
    try {
      refreshSucceeded =
        coordination && lifecycle
          ? await coordination.coordinateRefresh(lifecycle, refreshSession)
          : await refreshSession();
    } catch {
      return false;
    }
    if (!refreshSucceeded || terminating || !isCurrent(lifecycle)) return false;
    sessionVersion += 1;
    try {
      onSessionRefreshed?.();
    } catch {
      // A listener must not turn a successful refresh into a failure.
    }
    return true;
  }

  async function runActiveRefresh(
    lifecycle?: SessionLifecycleSnapshot,
  ): Promise<boolean> {
    try {
      return await performRefresh(lifecycle);
    } finally {
      activeRefresh = undefined;
    }
  }

  function refreshOnce(lifecycle?: SessionLifecycleSnapshot): Promise<boolean> {
    if (terminating) return Promise.resolve(false);
    activeRefresh ??= runActiveRefresh(lifecycle);
    return activeRefresh;
  }

  async function beginTermination(broadcast = true): Promise<void> {
    terminating = true;
    if (broadcast) coordination?.beginTermination(coordination.snapshot());
    // No refresh can start from here on, so only one already in flight can
    // still deliver cookies. `runActiveRefresh` never rejects.
    await activeRefresh;
  }

  async function performExpiration(): Promise<void> {
    try {
      await expireSession();
    } catch {
      // Expiration is best effort and must not replace the request response.
    }
  }

  function expireOnce(broadcast = true): Promise<void> {
    void beginTermination(broadcast);
    activeExpiration ??= performExpiration();
    return activeExpiration;
  }

  function expireRemotelyOnce(): Promise<void> {
    void beginTermination(false);
    activeExpiration ??= (async () => {
      try {
        await (onRemoteTermination?.() ?? expireSession());
      } catch {
        // Remote cleanup is best effort and must remain latched.
      }
    })();
    return activeExpiration;
  }

  /** The one place responses are classified, initial or retried. */
  async function classify(response: Response): Promise<ResponseClass> {
    if (response.status === 403) {
      return (await shouldExpireResponse(response.clone()))
        ? "revoked"
        : "pass";
    }
    if (response.status === 401) {
      return (await shouldRefreshResponse(response.clone()))
        ? "unauthenticated"
        : "pass";
    }
    return "pass";
  }

  async function send(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    const startingSessionVersion = sessionVersion;
    const lifecycle = coordination?.snapshot();
    const retryInput = input instanceof Request ? input.clone() : input;
    const response = await suppliedFetch(input, init);

    if (terminating || !isCurrent(lifecycle) || !shouldRefresh(input, init)) {
      return response;
    }
    const outcome = await classify(response);
    if (terminating || !isCurrent(lifecycle) || outcome === "pass")
      return response;
    if (outcome === "revoked") {
      // Cannot be refreshed: the refresh token belongs to the same session.
      await expireOnce();
      return response;
    }

    if (startingSessionVersion === sessionVersion) {
      const refreshSucceeded = await refreshOnce(lifecycle);
      if (terminating || !isCurrent(lifecycle)) return response;
      if (!refreshSucceeded) {
        await expireOnce();
        return response;
      }
    }

    if (
      terminating ||
      !isCurrent(lifecycle) ||
      !shouldRetryRequest(input, init)
    ) {
      return response;
    }

    // At most one replay. Whatever it answers is returned; only a session
    // failure (revoked or still unauthenticated) ends the session.
    const retryResponse = await suppliedFetch(retryInput, init);
    if (
      !terminating &&
      isCurrent(lifecycle) &&
      (await classify(retryResponse)) !== "pass"
    ) {
      await expireOnce();
    }
    return retryResponse;
  }

  coordination?.subscribe((event) => {
    if (event.type === "terminating") {
      const current = coordination.snapshot();
      if (current.lifecycleId === event.lifecycleId) void expireRemotelyOnce();
      return;
    }
    if (terminating) return;
    const current = coordination.snapshot();
    if (
      current.lifecycleId === event.lifecycleId &&
      event.generation > sessionVersion
    ) {
      sessionVersion = event.generation;
      try {
        onSessionRefreshed?.();
      } catch {
        // A listener must not break cross-tab coordination.
      }
    }
  });

  return {
    beginTermination: () => beginTermination(),
    fetch: send,
    isTerminating: () => terminating,
    resume() {
      terminating = false;
      activeExpiration = undefined;
      coordination?.beginNewLifecycle();
    },
  };
}

export function createRefreshCoordinatedFetch(
  options: RefreshCoordinatedFetchOptions,
): typeof globalThis.fetch {
  return createRefreshCoordinator(options).fetch;
}

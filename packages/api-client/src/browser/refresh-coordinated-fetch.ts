export interface RefreshCoordinatedFetchOptions {
  fetch?: typeof globalThis.fetch;
  onSessionExpired: () => Promise<void> | void;
  refreshSession: () => Promise<boolean>;
  shouldRefreshResponse?: (response: Response) => Promise<boolean> | boolean;
  /**
   * Whether a 403 response means the session itself has ended (for example
   * the backend's `session_inactive`). Such a session cannot be refreshed,
   * so it expires at once (once, however many requests see it) and the
   * response is returned unchanged. Only called for 403 responses to
   * requests that `shouldRefreshRequest` accepts; an ordinary permission
   * 403 must return `false` and is never refreshed, retried or signed out.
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

export function createRefreshCoordinatedFetch({
  fetch: suppliedFetch = globalThis.fetch.bind(globalThis),
  onSessionExpired: expireSession,
  refreshSession,
  shouldRefreshResponse = () => true,
  shouldExpireResponse = () => false,
  shouldRefreshRequest: shouldRefresh,
  shouldRetryRequest = () => true,
}: RefreshCoordinatedFetchOptions): typeof globalThis.fetch {
  let activeRefresh: Promise<boolean> | undefined;
  let activeExpiration: Promise<void> | undefined;
  let sessionExpired = false;
  let sessionVersion = 0;

  async function performRefresh(): Promise<boolean> {
    try {
      const refreshSucceeded = await refreshSession();
      if (refreshSucceeded) {
        sessionVersion += 1;
      }
      return refreshSucceeded;
    } catch {
      return false;
    }
  }

  async function runActiveRefresh(): Promise<boolean> {
    try {
      return await performRefresh();
    } finally {
      activeRefresh = undefined;
    }
  }

  function refreshOnce(): Promise<boolean> {
    if (!activeRefresh) {
      activeRefresh = runActiveRefresh();
    }
    return activeRefresh;
  }

  async function performExpiration(): Promise<void> {
    try {
      await expireSession();
    } catch {
      // Expiration is best effort and must not replace the request response.
    }
  }

  function expireOnce(): Promise<void> {
    sessionExpired = true;
    if (!activeExpiration) {
      activeExpiration = performExpiration();
    }
    return activeExpiration;
  }

  async function send(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    const startingSessionVersion = sessionVersion;
    const retryInput = input instanceof Request ? input.clone() : input;
    const response = await suppliedFetch(input, init);

    if (
      response.status === 403 &&
      !sessionExpired &&
      shouldRefresh(input, init) &&
      (await shouldExpireResponse(response.clone()))
    ) {
      await expireOnce();
      return response;
    }

    if (
      response.status !== 401 ||
      sessionExpired ||
      !shouldRefresh(input, init)
    ) {
      return response;
    }
    if (!(await shouldRefreshResponse(response.clone()))) {
      return response;
    }

    if (startingSessionVersion === sessionVersion) {
      const refreshSucceeded = await refreshOnce();
      if (!refreshSucceeded) {
        await expireOnce();
        return response;
      }
    }

    if (!shouldRetryRequest(input, init)) {
      return response;
    }

    const retryResponse = await suppliedFetch(retryInput, init);
    if (
      retryResponse.status === 401 &&
      (await shouldRefreshResponse(retryResponse.clone()))
    ) {
      await expireOnce();
    }
    return retryResponse;
  }

  return send;
}

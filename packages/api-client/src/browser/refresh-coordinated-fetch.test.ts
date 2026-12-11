import { describe, expect, it, vi } from "vitest";
import {
  createRefreshCoordinatedFetch,
  createRefreshCoordinator,
} from "./refresh-coordinated-fetch";

const protectedRequest = "http://portal.test/api/account";

describe("createRefreshCoordinatedFetch", () => {
  it("passes successful requests through unchanged", async () => {
    const response = Response.json({ ok: true });
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response);
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired: vi.fn(),
      refreshSession: vi.fn().mockResolvedValue(true),
      shouldRefreshRequest: () => true,
    });

    await expect(coordinatedFetch(protectedRequest)).resolves.toBe(response);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("retries a 401 once after a successful refresh", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const refreshSession = vi.fn().mockResolvedValue(true);
    const onSessionExpired = vi.fn();
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired,
      refreshSession,
      shouldRefreshRequest: () => true,
    });

    await expect(coordinatedFetch(protectedRequest)).resolves.toMatchObject({
      status: 200,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it("clones a Request so a queued retry keeps its body", async () => {
    const bodies: string[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
      bodies.push(await (input as Request).text());
      return new Response(null, { status: bodies.length === 1 ? 401 : 204 });
    });
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired: vi.fn(),
      refreshSession: vi.fn().mockResolvedValue(true),
      shouldRefreshRequest: () => true,
    });

    await coordinatedFetch(
      new Request(protectedRequest, { body: "request-body", method: "POST" }),
    );

    expect(bodies).toEqual(["request-body", "request-body"]);
  });

  it("shares one refresh while concurrent 401 requests wait", async () => {
    let finishRefresh: ((value: boolean) => void) | undefined;
    const refreshPending = new Promise<boolean>((resolve) => {
      finishRefresh = resolve;
    });
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValue(Response.json({ ok: true }));
    const refreshSession = vi.fn(() => refreshPending);
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired: vi.fn(),
      refreshSession,
      shouldRefreshRequest: () => true,
    });

    const first = coordinatedFetch("http://portal.test/api/first");
    const second = coordinatedFetch("http://portal.test/api/second");
    await vi.waitFor(() => expect(refreshSession).toHaveBeenCalledOnce());
    finishRefresh?.(true);

    await expect(Promise.all([first, second])).resolves.toEqual([
      expect.objectContaining({ status: 200 }),
      expect.objectContaining({ status: 200 }),
    ]);
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("uses a completed concurrent refresh for a late 401 response", async () => {
    let finishLateRequest: ((response: Response) => void) | undefined;
    const lateResponse = new Promise<Response>((resolve) => {
      finishLateRequest = resolve;
    });
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockImplementationOnce(() => lateResponse)
      .mockResolvedValue(Response.json({ ok: true }));
    const refreshSession = vi.fn().mockResolvedValue(true);
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired: vi.fn(),
      refreshSession,
      shouldRefreshRequest: () => true,
    });

    const first = coordinatedFetch("http://portal.test/api/first");
    const late = coordinatedFetch("http://portal.test/api/late");
    await first;
    finishLateRequest?.(new Response(null, { status: 401 }));
    await late;

    expect(refreshSession).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("expires the session once when refresh fails", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const refreshSession = vi.fn().mockResolvedValue(false);
    const onSessionExpired = vi.fn();
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired,
      refreshSession,
      shouldRefreshRequest: () => true,
    });

    await Promise.all([
      coordinatedFetch("http://portal.test/api/first"),
      coordinatedFetch("http://portal.test/api/second"),
    ]);
    await coordinatedFetch("http://portal.test/api/third");

    expect(refreshSession).toHaveBeenCalledOnce();
    expect(onSessionExpired).toHaveBeenCalledOnce();
  });

  it("treats a thrown refresh error as a failed refresh", async () => {
    const response = new Response(null, { status: 401 });
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response);
    const onSessionExpired = vi.fn();
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired,
      refreshSession: vi.fn().mockRejectedValue(new Error("unavailable")),
      shouldRefreshRequest: () => true,
    });

    await expect(coordinatedFetch(protectedRequest)).resolves.toBe(response);
    expect(onSessionExpired).toHaveBeenCalledOnce();
  });

  it("clears the active refresh when refresh throws synchronously", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const refreshSession = vi.fn<() => Promise<boolean>>(() => {
      throw new Error("synchronous adapter failure");
    });
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired: vi.fn(),
      refreshSession,
      shouldRefreshRequest: () => true,
    });

    await coordinatedFetch(protectedRequest);
    await coordinatedFetch(protectedRequest);

    expect(refreshSession).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("swallows expiration errors and expires concurrently only once", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const onSessionExpired = vi
      .fn()
      .mockRejectedValue(new Error("logout unavailable"));
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired,
      refreshSession: vi.fn().mockResolvedValue(false),
      shouldRefreshRequest: () => true,
    });

    await expect(
      Promise.all([
        coordinatedFetch("http://portal.test/api/first"),
        coordinatedFetch("http://portal.test/api/second"),
      ]),
    ).resolves.toHaveLength(2);
    expect(onSessionExpired).toHaveBeenCalledOnce();
  });

  it("does not refresh again when the retried request returns 401", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const refreshSession = vi.fn().mockResolvedValue(true);
    const onSessionExpired = vi.fn();
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired,
      refreshSession,
      shouldRefreshRequest: () => true,
    });

    await coordinatedFetch(protectedRequest);

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(onSessionExpired).toHaveBeenCalledOnce();
  });

  it("refreshes the session but never resends a request that must not be replayed", async () => {
    const unauthorized = new Response(null, { status: 401 });
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(unauthorized);
    const refreshSession = vi.fn().mockResolvedValue(true);
    const onSessionExpired = vi.fn();
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired,
      refreshSession,
      shouldRefreshRequest: () => true,
      shouldRetryRequest: () => false,
    });

    await expect(coordinatedFetch(protectedRequest)).resolves.toBe(
      unauthorized,
    );
    expect(fetch).toHaveBeenCalledOnce();
    expect(refreshSession).toHaveBeenCalledOnce();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it("passes through requests that are not eligible for refresh", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const refreshSession = vi.fn().mockResolvedValue(true);
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired: vi.fn(),
      refreshSession,
      shouldRefreshRequest: () => false,
    });

    await coordinatedFetch(protectedRequest);

    expect(fetch).toHaveBeenCalledOnce();
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it("passes through a retryable 401 response without refreshing", async () => {
    const response = Response.json(
      { code: "invalid_two_factor_code" },
      { status: 401 },
    );
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response);
    const refreshSession = vi.fn().mockResolvedValue(true);
    const onSessionExpired = vi.fn();
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired,
      refreshSession,
      shouldRefreshRequest: () => true,
      shouldRefreshResponse: async (candidate) =>
        ((await candidate.json()) as { code?: string }).code !==
        "invalid_two_factor_code",
    });

    await expect(coordinatedFetch(protectedRequest)).resolves.toBe(response);
    expect(fetch).toHaveBeenCalledOnce();
    expect(refreshSession).not.toHaveBeenCalled();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  it("does not expire the session when a retried 401 is retryable", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json({ code: "invalid_two_factor_code" }, { status: 401 }),
      );
    const refreshSession = vi.fn().mockResolvedValue(true);
    const onSessionExpired = vi.fn();
    const coordinatedFetch = createRefreshCoordinatedFetch({
      fetch,
      onSessionExpired,
      refreshSession,
      shouldRefreshRequest: () => true,
      shouldRefreshResponse: async (candidate) => {
        if (!candidate.headers.get("content-type")?.includes("json")) {
          return true;
        }
        return (
          ((await candidate.json()) as { code?: string }).code !==
          "invalid_two_factor_code"
        );
      },
    });

    await coordinatedFetch(protectedRequest);

    expect(refreshSession).toHaveBeenCalledOnce();
    expect(onSessionExpired).not.toHaveBeenCalled();
  });

  describe("session revocation (403)", () => {
    const revoked = () =>
      Response.json({ code: "session_inactive" }, { status: 403 });
    const isRevocation = async (candidate: Response) =>
      ((await candidate.json()) as { code?: string }).code ===
      "session_inactive";

    it("expires a revoked session once, without refreshing or retrying", async () => {
      const fetch = vi.fn<typeof globalThis.fetch>(async () => revoked());
      const refreshSession = vi.fn().mockResolvedValue(true);
      const onSessionExpired = vi.fn();
      const coordinatedFetch = createRefreshCoordinatedFetch({
        fetch,
        onSessionExpired,
        refreshSession,
        shouldExpireResponse: isRevocation,
        shouldRefreshRequest: () => true,
      });

      const responses = await Promise.all([
        coordinatedFetch(protectedRequest),
        coordinatedFetch(protectedRequest),
        coordinatedFetch(protectedRequest),
      ]);

      expect(responses.map((response) => response.status)).toEqual([
        403, 403, 403,
      ]);
      expect(fetch).toHaveBeenCalledTimes(3);
      expect(refreshSession).not.toHaveBeenCalled();
      expect(onSessionExpired).toHaveBeenCalledOnce();

      await coordinatedFetch(protectedRequest);
      expect(onSessionExpired).toHaveBeenCalledOnce();
    });

    it("never refreshes, retries or expires on an ordinary permission 403", async () => {
      const forbidden = Response.json({ code: "forbidden" }, { status: 403 });
      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValue(forbidden);
      const refreshSession = vi.fn().mockResolvedValue(true);
      const onSessionExpired = vi.fn();
      const coordinatedFetch = createRefreshCoordinatedFetch({
        fetch,
        onSessionExpired,
        refreshSession,
        shouldExpireResponse: isRevocation,
        shouldRefreshRequest: () => true,
      });

      await expect(coordinatedFetch(protectedRequest)).resolves.toBe(forbidden);
      expect(fetch).toHaveBeenCalledOnce();
      expect(refreshSession).not.toHaveBeenCalled();
      expect(onSessionExpired).not.toHaveBeenCalled();
    });

    it("ignores revocations for requests it does not manage", async () => {
      const fetch = vi.fn<typeof globalThis.fetch>(async () => revoked());
      const onSessionExpired = vi.fn();
      const shouldExpireResponse = vi.fn(isRevocation);
      const coordinatedFetch = createRefreshCoordinatedFetch({
        fetch,
        onSessionExpired,
        refreshSession: vi.fn(),
        shouldExpireResponse,
        shouldRefreshRequest: () => false,
      });

      await coordinatedFetch(protectedRequest);

      expect(shouldExpireResponse).not.toHaveBeenCalled();
      expect(onSessionExpired).not.toHaveBeenCalled();
    });

    it("leaves a 403 untouched when no revocation check is configured", async () => {
      const fetch = vi.fn<typeof globalThis.fetch>(async () => revoked());
      const onSessionExpired = vi.fn();
      const coordinatedFetch = createRefreshCoordinatedFetch({
        fetch,
        onSessionExpired,
        refreshSession: vi.fn(),
        shouldRefreshRequest: () => true,
      });

      await coordinatedFetch(protectedRequest);

      expect(onSessionExpired).not.toHaveBeenCalled();
    });
  });

  describe("retried responses", () => {
    const sessionInactive = () =>
      Response.json({ code: "session_inactive" }, { status: 403 });
    const code = async (candidate: Response) =>
      ((await candidate.json()) as { code?: string } | null)?.code;
    const isRevocation = async (candidate: Response) =>
      (await code(candidate)) === "session_inactive";
    const isSessionFailure = async (candidate: Response) => {
      const value = await code(candidate).catch(() => undefined);
      return value === undefined || value === "authentication_required";
    };

    function coordinatorAnswering(retry: Response) {
      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValueOnce(new Response(null, { status: 401 }))
        .mockResolvedValueOnce(retry);
      const refreshSession = vi.fn().mockResolvedValue(true);
      const onSessionExpired = vi.fn();
      const coordinatedFetch = createRefreshCoordinatedFetch({
        fetch,
        onSessionExpired,
        refreshSession,
        shouldExpireResponse: isRevocation,
        shouldRefreshRequest: () => true,
        shouldRefreshResponse: isSessionFailure,
      });
      return { coordinatedFetch, fetch, onSessionExpired, refreshSession };
    }

    it("ends the session once, without another refresh, when the replay answers session_inactive", async () => {
      const retry = sessionInactive();
      const { coordinatedFetch, fetch, onSessionExpired, refreshSession } =
        coordinatorAnswering(retry);

      const response = await coordinatedFetch(protectedRequest);

      expect(response).toBe(retry);
      // The caller can still read the body the classifier inspected.
      await expect(response.json()).resolves.toEqual({
        code: "session_inactive",
      });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(refreshSession).toHaveBeenCalledOnce();
      expect(onSessionExpired).toHaveBeenCalledOnce();

      await coordinatedFetch(protectedRequest);
      expect(onSessionExpired).toHaveBeenCalledOnce();
      expect(refreshSession).toHaveBeenCalledOnce();
    });

    it("returns an ordinary permission 403 from the replay without ending the session", async () => {
      const retry = Response.json({ code: "forbidden" }, { status: 403 });
      const { coordinatedFetch, fetch, onSessionExpired } =
        coordinatorAnswering(retry);

      const response = await coordinatedFetch(protectedRequest);

      expect(response).toBe(retry);
      await expect(response.json()).resolves.toEqual({ code: "forbidden" });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(onSessionExpired).not.toHaveBeenCalled();
    });

    it("ends the session once when the replay is still unauthenticated", async () => {
      const retry = Response.json(
        { code: "authentication_required" },
        { status: 401 },
      );
      const { coordinatedFetch, onSessionExpired, refreshSession } =
        coordinatorAnswering(retry);

      const response = await coordinatedFetch(protectedRequest);

      expect(response).toBe(retry);
      await expect(response.json()).resolves.toEqual({
        code: "authentication_required",
      });
      expect(refreshSession).toHaveBeenCalledOnce();
      expect(onSessionExpired).toHaveBeenCalledOnce();
    });

    it("returns a domain 401 from the replay to the caller", async () => {
      const retry = Response.json(
        { code: "mfa_verification_failed" },
        { status: 401 },
      );
      const { coordinatedFetch, onSessionExpired } =
        coordinatorAnswering(retry);

      await expect(coordinatedFetch(protectedRequest)).resolves.toBe(retry);
      expect(onSessionExpired).not.toHaveBeenCalled();
    });
  });

  describe("termination takes precedence over refresh", () => {
    function deferred<T>() {
      let resolve: (value: T) => void = () => undefined;
      const promise = new Promise<T>((settle) => {
        resolve = settle;
      });
      return { promise, resolve };
    }

    /** First request to `/a` answers 401; `/b` answers session_inactive. */
    function heldRefreshCoordinator() {
      const refresh = deferred<boolean>();
      const unauthorized = new Response(null, { status: 401 });
      let requestsToA = 0;
      const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
        if (String(input).endsWith("/b")) {
          return Response.json({ code: "session_inactive" }, { status: 403 });
        }
        requestsToA += 1;
        return requestsToA === 1 ? unauthorized : Response.json({ ok: true });
      });
      const refreshSession = vi.fn(() => refresh.promise);
      const onSessionExpired = vi.fn();
      const onSessionRefreshed = vi.fn();
      const coordinator = createRefreshCoordinator({
        fetch,
        onSessionExpired,
        onSessionRefreshed,
        refreshSession,
        shouldExpireResponse: async (candidate) =>
          ((await candidate.json()) as { code?: string }).code ===
          "session_inactive",
        shouldRefreshRequest: () => true,
      });
      const replays = () => requestsToA - 1;
      return {
        coordinator,
        fetch,
        onSessionExpired,
        onSessionRefreshed,
        refresh,
        refreshSession,
        replays,
        unauthorized,
      };
    }

    it.each([
      ["succeeds", true],
      ["fails", false],
    ])(
      "never replays or reports a refresh that %s after a revocation started termination",
      async (_, refreshResult) => {
        const t = heldRefreshCoordinator();

        const first = t.coordinator.fetch("http://portal.test/a");
        await vi.waitFor(() => expect(t.refreshSession).toHaveBeenCalledOnce());
        const revoked = t.coordinator.fetch("http://portal.test/b");
        await vi.waitFor(() =>
          expect(t.onSessionExpired).toHaveBeenCalledOnce(),
        );
        expect(t.coordinator.isTerminating()).toBe(true);

        t.refresh.resolve(refreshResult);

        await expect(first).resolves.toBe(t.unauthorized);
        await expect(revoked).resolves.toMatchObject({ status: 403 });
        expect(t.replays()).toBe(0);
        expect(t.onSessionRefreshed).not.toHaveBeenCalled();
        expect(t.onSessionExpired).toHaveBeenCalledOnce();
      },
    );

    it("settles beginTermination only after the refresh in flight", async () => {
      const t = heldRefreshCoordinator();
      const first = t.coordinator.fetch("http://portal.test/a");
      await vi.waitFor(() => expect(t.refreshSession).toHaveBeenCalledOnce());

      let settled = false;
      const termination = t.coordinator.beginTermination().then(() => {
        settled = true;
      });
      await Promise.resolve();
      await Promise.resolve();
      expect(settled).toBe(false);

      t.refresh.resolve(true);
      await termination;
      await expect(first).resolves.toBe(t.unauthorized);
      expect(t.replays()).toBe(0);
      expect(t.onSessionRefreshed).not.toHaveBeenCalled();
      // A manual termination does not call the expiry callback itself.
      expect(t.onSessionExpired).not.toHaveBeenCalled();
    });

    it("starts no refresh once termination began, and resumes for a new session", async () => {
      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValue(new Response(null, { status: 401 }));
      const refreshSession = vi.fn().mockResolvedValue(true);
      const onSessionExpired = vi.fn();
      const coordinator = createRefreshCoordinator({
        fetch,
        onSessionExpired,
        refreshSession,
        shouldRefreshRequest: () => true,
      });

      await coordinator.beginTermination();
      await coordinator.fetch(protectedRequest);
      expect(refreshSession).not.toHaveBeenCalled();
      expect(onSessionExpired).not.toHaveBeenCalled();

      coordinator.resume();
      expect(coordinator.isTerminating()).toBe(false);
      fetch
        .mockResolvedValueOnce(new Response(null, { status: 401 }))
        .mockResolvedValueOnce(Response.json({ ok: true }));
      await expect(coordinator.fetch(protectedRequest)).resolves.toMatchObject({
        status: 200,
      });
      expect(refreshSession).toHaveBeenCalledOnce();
    });

    it("expires once when several requests see the revocation during a refresh", async () => {
      const t = heldRefreshCoordinator();
      const first = t.coordinator.fetch("http://portal.test/a");
      await vi.waitFor(() => expect(t.refreshSession).toHaveBeenCalledOnce());

      const revocations = Promise.all([
        t.coordinator.fetch("http://portal.test/b"),
        t.coordinator.fetch("http://portal.test/b"),
        t.coordinator.fetch("http://portal.test/b"),
      ]);
      await vi.waitFor(() => expect(t.coordinator.isTerminating()).toBe(true));
      t.refresh.resolve(true);

      await Promise.all([first, revocations]);
      expect(t.onSessionExpired).toHaveBeenCalledOnce();
      expect(t.refreshSession).toHaveBeenCalledOnce();
      expect(t.replays()).toBe(0);
    });

    it("notifies a successful refresh when no termination started", async () => {
      const t = heldRefreshCoordinator();
      const first = t.coordinator.fetch("http://portal.test/a");
      await vi.waitFor(() => expect(t.refreshSession).toHaveBeenCalledOnce());
      t.refresh.resolve(true);

      await expect(first).resolves.toMatchObject({ status: 200 });
      expect(t.onSessionRefreshed).toHaveBeenCalledOnce();
      expect(t.replays()).toBe(1);
    });
  });
});

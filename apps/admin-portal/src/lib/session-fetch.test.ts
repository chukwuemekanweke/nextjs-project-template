import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isPortalSessionTerminating,
  registerPrivateData,
  resetPortalSessionTermination,
} from "./logout";
import {
  createPortalSession,
  createPortalSessionFetch,
  onSessionRefreshed,
} from "./session-fetch";

const location = {
  hash: "#event",
  origin: "http://portal.test",
  pathname: "/audit",
  search: "?page=2",
};

afterEach(() => {
  resetPortalSessionTermination();
});

describe("createPortalSessionFetch", () => {
  it.each([location.pathname, ...["/sign-in"]])(
    "reconciles stored termination safely at %s",
    async (pathname) => {
      const redirect = vi.fn();
      const fetch = vi.fn(async () => Response.json({ private: true }));
      const stored = JSON.stringify({
        generation: 0,
        lifecycleId: "ended",
        terminating: true,
        outcome: {
          backendRevocation: "unconfirmed",
          localCleanup: "confirmed",
        },
      });
      vi.stubGlobal("window", {
        localStorage: { getItem: () => stored, setItem: vi.fn() },
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      });
      vi.stubGlobal("document", {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      });
      vi.stubGlobal("BroadcastChannel", undefined);
      vi.stubGlobal("addEventListener", vi.fn());
      try {
        const session = createPortalSession({
          fetch,
          redirect,
          getLocation: () => ({ ...location, pathname }),
        });
        if (pathname === location.pathname) {
          await expect(session.fetch("/api/account")).rejects.toMatchObject({
            name: "AbortError",
          });
          await vi.waitFor(() => expect(redirect).toHaveBeenCalledOnce());
          expect(redirect.mock.calls[0]?.[0]).toContain("backend_unconfirmed");
        } else {
          await session.authenticate(async () => undefined);
          expect(redirect).not.toHaveBeenCalled();
        }
        expect(fetch).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
        resetPortalSessionTermination();
      }
    },
  );
  it.each(["authentication_required", "invalid_access_token"])(
    "refreshes and retries after a %s problem",
    async (code) => {
      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValueOnce(
          Response.json(
            { code, correlationId: "0HN8:1", status: 401 },
            {
              headers: { "content-type": "application/problem+json" },
              status: 401,
            },
          ),
        )
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
        .mockResolvedValueOnce(Response.json({ ok: true }));
      const sessionFetch = createPortalSessionFetch({
        fetch,
        getLocation: () => location,
        redirect: vi.fn(),
      });

      await expect(
        sessionFetch("http://portal.test/api/v1/admin/users"),
      ).resolves.toMatchObject({
        status: 200,
      });
      expect(fetch).toHaveBeenCalledTimes(3);
    },
  );

  it.each([
    ["a section-level permission denial", "forbidden"],
    ["an uncoded denial", undefined],
  ])(
    "returns a 403 for %s to the caller without refreshing or signing out",
    async (_, code) => {
      const denied = Response.json(
        { ...(code ? { code } : {}), status: 403 },
        { status: 403 },
      );
      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(denied);
      const redirect = vi.fn();
      const sessionFetch = createPortalSessionFetch({
        fetch,
        getLocation: () => location,
        redirect,
      });

      await expect(
        sessionFetch("http://portal.test/api/v1/admin/audit-logs"),
      ).resolves.toBe(denied);
      expect(fetch).toHaveBeenCalledOnce();
      expect(redirect).not.toHaveBeenCalled();
    },
  );

  it("leaves a domain 401 code with the caller", async () => {
    const rejected = Response.json(
      { code: "mfa_verification_failed", status: 401 },
      { status: 401 },
    );
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(rejected);
    const redirect = vi.fn();
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect,
    });

    await expect(
      sessionFetch("http://portal.test/api/v1/admin/users"),
    ).resolves.toBe(rejected);
    expect(fetch).toHaveBeenCalledOnce();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("refreshes and retries an eligible same-origin request", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect: vi.fn(),
    });

    await expect(
      sessionFetch("http://portal.test/api/audit"),
    ).resolves.toMatchObject({ status: 200 });
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/auth/session/refresh", {
      credentials: "same-origin",
      method: "POST",
    });
  });

  it.each([
    "http://api.test/api/audit",
    "http://portal.test/api/auth/session/refresh",
    "http://portal.test/sign-in",
  ])("does not refresh an excluded request: %s", async (url) => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect: vi.fn(),
    });

    await sessionFetch(url);

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("clears the session and restores the current destination when refresh fails", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json({
          backendRevocation: "confirmed",
          localCleanup: "confirmed",
        }),
      );
    const redirect = vi.fn();
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect,
    });

    await sessionFetch("http://portal.test/api/audit");

    expect(fetch).toHaveBeenNthCalledWith(3, "/api/auth/session", {
      credentials: "same-origin",
      method: "DELETE",
    });
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faudit%3Fpage%3D2%23event",
    );
  });

  it("does not refresh for a coded 401 such as a rejected step-up code", async () => {
    const rejected = Response.json(
      { code: "mfa_verification_failed", status: 401 },
      { status: 401 },
    );
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(rejected);
    const redirect = vi.fn();
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect,
    });

    await expect(
      sessionFetch("http://portal.test/api/v1/admin/users/u/lock", {
        method: "POST",
      }),
    ).resolves.toBe(rejected);
    expect(fetch).toHaveBeenCalledOnce();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("refreshes an expired session but never resends a privileged admin write", async () => {
    const unauthorized = new Response(null, { status: 401 });
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(unauthorized)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect: vi.fn(),
    });

    await expect(
      sessionFetch("http://portal.test/api/v1/admin/users/u/lock", {
        body: JSON.stringify({ code: "123456", reason: "Fraud" }),
        method: "POST",
      }),
    ).resolves.toBe(unauthorized);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith("/api/auth/session/refresh", {
      credentials: "same-origin",
      method: "POST",
    });
  });

  it("refreshes but never replays a provider activation carrying step-up authentication", async () => {
    const unauthorized = new Response(null, { status: 401 });
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(unauthorized)
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect: vi.fn(),
    });

    await expect(
      sessionFetch(
        "http://portal.test/api/v1/payment-providers/provider-id/activation",
        {
          body: JSON.stringify({ isActive: true }),
          headers: { "X-Admin-Step-Up-Code": "123456" },
          method: "PUT",
        },
      ),
    ).resolves.toBe(unauthorized);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith("/api/auth/session/refresh", {
      credentials: "same-origin",
      method: "POST",
    });
  });

  it("still retries admin reads after a refresh", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ items: [] }));
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect: vi.fn(),
    });

    await expect(
      sessionFetch("http://portal.test/api/v1/admin/users"),
    ).resolves.toMatchObject({ status: 200 });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("ends a revoked session (403 session_inactive) once, without refreshing", async () => {
    const redirect = vi.fn();
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      if (String(input) === "/api/auth/session" && init?.method === "DELETE") {
        return Response.json({
          backendRevocation: "confirmed",
          localCleanup: "confirmed",
        });
      }
      return Response.json(
        { code: "session_inactive", correlationId: "0HN8:2", status: 403 },
        {
          headers: { "content-type": "application/problem+json" },
          status: 403,
        },
      );
    });
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect,
    });

    const responses = await Promise.all([
      sessionFetch("http://portal.test/api/v1/authentication/me/permissions"),
      sessionFetch("http://portal.test/api/v1/admin/users"),
      sessionFetch("http://portal.test/api/v1/admin/audit-logs"),
    ]);

    expect(responses.map((response) => response.status)).toEqual([
      403, 403, 403,
    ]);
    const calls = fetch.mock.calls.map(([input, init]) => ({
      method: init?.method ?? "GET",
      url: String(input),
    }));
    expect(calls.filter(({ url }) => url.endsWith("/refresh"))).toEqual([]);
    expect(
      calls.filter(
        ({ method, url }) => method === "DELETE" && url === "/api/auth/session",
      ),
    ).toHaveLength(1);
    expect(redirect).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faudit%3Fpage%3D2%23event",
    );
  });

  it("never replays a privileged write when its session is revoked", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) =>
      String(input) === "/api/auth/session"
        ? new Response(null, { status: 204 })
        : Response.json({ code: "session_inactive" }, { status: 403 }),
    );
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect: vi.fn(),
    });

    await sessionFetch("http://portal.test/api/v1/admin/users/u/lock", {
      body: JSON.stringify({ reason: "Fraud" }),
      method: "POST",
    });

    expect(
      fetch.mock.calls.filter(([input]) => String(input).endsWith("/lock")),
    ).toHaveLength(1);
  });

  it("tells subscribers when the browser refreshed the session", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const listener = vi.fn();
    const unsubscribe = onSessionRefreshed(listener);
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect: vi.fn(),
    });

    try {
      await sessionFetch("http://portal.test/api/v1/admin/users");
      expect(listener).toHaveBeenCalledOnce();
    } finally {
      unsubscribe();
    }

    fetch
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    await createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect: vi.fn(),
    })("http://portal.test/api/v1/admin/users");
    expect(listener).toHaveBeenCalledOnce();
  });
});

/*
 * Every termination trigger runs through the one `logoutPortalSession`
 * workflow, coordinated with the transport's refreshes. Network answers are
 * scripted and held with explicit promises, never delays.
 */
describe("portal session termination", () => {
  const revoked = () =>
    Response.json({ code: "session_inactive" }, { status: 403 });

  /**
   * `/api/v1/admin/users` answers 401 once, then 200; `/revoked` answers
   * session_inactive; the refresh is held until `releaseRefresh`.
   */
  function scriptedBff({ holdLogout = false, refreshStatus = 204 } = {}) {
    const events: string[] = [];
    let releaseRefresh: () => void = () => undefined;
    let releaseLogout: () => void = () => undefined;
    let usersCalls = 0;
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = String(input);
      if (url === "/api/auth/session/refresh") {
        events.push("refresh:sent");
        await new Promise<void>((resolve) => {
          releaseRefresh = resolve;
        });
        events.push("refresh:answered");
        return new Response(null, { status: refreshStatus });
      }
      if (url === "/api/auth/session" && init?.method === "DELETE") {
        events.push("logout");
        if (holdLogout) {
          await new Promise<void>((resolve) => {
            releaseLogout = resolve;
          });
        }
        return Response.json({
          backendRevocation: "confirmed",
          localCleanup: "confirmed",
        });
      }
      if (url.endsWith("/revoked")) return revoked();
      usersCalls += 1;
      events.push(`users:${usersCalls}`);
      return usersCalls === 1
        ? new Response(null, { status: 401 })
        : Response.json({ items: [] });
    });
    const redirect = vi.fn();
    const refreshed = vi.fn();
    const privateData = {
      cancelPrivateRequests: vi.fn(async () => {
        events.push("cancelled");
      }),
      clearPrivateData: vi.fn(() => events.push("cleared")),
    };
    const unregister = registerPrivateData(privateData);
    const session = createPortalSession({
      fetch,
      getLocation: () => location,
      onSessionRefreshed: refreshed,
      redirect,
    });
    return {
      events,
      fetch,
      privateData,
      redirect,
      refreshed,
      release: () => releaseRefresh(),
      releaseLogout: () => releaseLogout(),
      session,
      unregister,
      logoutCount: () => events.filter((event) => event === "logout").length,
    };
  }

  afterEach(() => {
    registerPrivateData({
      cancelPrivateRequests: async () => undefined,
      clearPrivateData: () => undefined,
    })();
  });

  it("revocation during a refresh: no replay, no refresh notice, logout after the refresh answer", async () => {
    const bff = scriptedBff();
    const users = bff.session.fetch("http://portal.test/api/v1/admin/users");
    await vi.waitFor(() => expect(bff.events).toContain("refresh:sent"));

    const ended = bff.session.fetch("http://portal.test/api/v1/admin/revoked");
    await vi.waitFor(() => expect(isPortalSessionTerminating()).toBe(true));
    await vi.waitFor(() => expect(bff.events).toContain("cancelled"));
    expect(bff.events).not.toContain("logout");

    bff.release();
    await expect(users).resolves.toMatchObject({ status: 401 });
    await expect(ended).resolves.toMatchObject({ status: 403 });
    await vi.waitFor(() => expect(bff.redirect).toHaveBeenCalledOnce());

    expect(bff.events).toEqual([
      "users:1",
      "refresh:sent",
      "cancelled",
      "refresh:answered",
      "logout",
      "cleared",
    ]);
    expect(bff.refreshed).not.toHaveBeenCalled();
    expect(bff.redirect).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faudit%3Fpage%3D2%23event",
    );
    bff.unregister();
  });

  it("refresh failing after termination began still ends the session once", async () => {
    const bff = scriptedBff({ refreshStatus: 401 });
    const users = bff.session.fetch("http://portal.test/api/v1/admin/users");
    await vi.waitFor(() => expect(bff.events).toContain("refresh:sent"));
    const ended = bff.session.fetch("http://portal.test/api/v1/admin/revoked");
    await vi.waitFor(() => expect(isPortalSessionTerminating()).toBe(true));

    bff.release();
    await Promise.all([users, ended]);
    await vi.waitFor(() => expect(bff.redirect).toHaveBeenCalledOnce());

    expect(bff.logoutCount()).toBe(1);
    expect(bff.events.filter((e) => e.startsWith("users:"))).toEqual([
      "users:1",
    ]);
    bff.unregister();
  });

  it.each([
    ["manual sign-out", undefined, "/sign-in"],
    [
      "eligibility revocation",
      "admin_access_revoked" as const,
      "/sign-in?notice=admin_access_revoked",
    ],
  ])(
    "%s during an active refresh waits for it and never replays",
    async (_, reason, destination) => {
      const bff = scriptedBff();
      const users = bff.session.fetch("http://portal.test/api/v1/admin/users");
      await vi.waitFor(() => expect(bff.events).toContain("refresh:sent"));

      const termination = bff.session.terminate({ reason });
      expect(isPortalSessionTerminating()).toBe(true);
      await vi.waitFor(() => expect(bff.events).toContain("cancelled"));
      expect(bff.events).not.toContain("logout");

      bff.release();
      await termination;
      await expect(users).resolves.toMatchObject({ status: 401 });

      expect(bff.events).toEqual([
        "users:1",
        "refresh:sent",
        "cancelled",
        "refresh:answered",
        "logout",
        "cleared",
      ]);
      expect(bff.refreshed).not.toHaveBeenCalled();
      expect(bff.redirect).toHaveBeenCalledOnce();
      expect(bff.redirect).toHaveBeenCalledWith(destination);
      bff.unregister();
    },
  );

  it("manual sign-out and a session revocation share one logout and redirect", async () => {
    const bff = scriptedBff();

    await Promise.all([
      bff.session.terminate(),
      bff.session.fetch("http://portal.test/api/v1/admin/revoked"),
      bff.session.fetch("http://portal.test/api/v1/admin/revoked"),
    ]);
    await vi.waitFor(() => expect(bff.redirect).toHaveBeenCalledOnce());

    expect(bff.logoutCount()).toBe(1);
    expect(bff.privateData.clearPrivateData).toHaveBeenCalledOnce();
    expect(bff.redirect).toHaveBeenCalledWith("/sign-in");
    bff.unregister();
  });

  it("eligibility revocation joining a session_inactive expiry keeps the access-removed notice", async () => {
    const bff = scriptedBff({ holdLogout: true });

    const ended = bff.session.fetch("http://portal.test/api/v1/admin/revoked");
    await vi.waitFor(() => expect(bff.events).toContain("logout"));
    const revocation = bff.session.terminate({
      reason: "admin_access_revoked",
    });
    bff.releaseLogout();
    await Promise.all([ended, revocation]);
    await vi.waitFor(() => expect(bff.redirect).toHaveBeenCalledOnce());

    expect(bff.logoutCount()).toBe(1);
    expect(bff.redirect).toHaveBeenCalledWith(
      "/sign-in?notice=admin_access_revoked",
    );
    bff.unregister();
  });

  it("refresh failure and manual sign-out share one logout", async () => {
    const bff = scriptedBff({ refreshStatus: 401 });
    const users = bff.session.fetch("http://portal.test/api/v1/admin/users");
    await vi.waitFor(() => expect(bff.events).toContain("refresh:sent"));
    bff.release();
    const signOut = bff.session.terminate();

    await Promise.all([users, signOut]);
    await vi.waitFor(() => expect(bff.redirect).toHaveBeenCalledOnce());

    expect(bff.logoutCount()).toBe(1);
    expect(bff.privateData.clearPrivateData).toHaveBeenCalledOnce();
    bff.unregister();
  });

  it("a new session after sign-in refreshes and replays normally", async () => {
    const bff = scriptedBff();
    await bff.session.terminate();
    expect(bff.redirect).toHaveBeenCalledOnce();

    // Terminated: a 401 is returned as is.
    await expect(
      bff.session.fetch("http://portal.test/api/v1/admin/users"),
    ).resolves.toMatchObject({ status: 401 });
    expect(bff.events).not.toContain("refresh:sent");

    bff.session.resume();
    expect(isPortalSessionTerminating()).toBe(false);
    bff.fetch.mockImplementationOnce(
      async () => new Response(null, { status: 401 }),
    );
    const users = bff.session.fetch("http://portal.test/api/v1/admin/users");
    await vi.waitFor(() => expect(bff.events).toContain("refresh:sent"));
    bff.release();

    await expect(users).resolves.toMatchObject({ status: 200 });
    expect(bff.refreshed).toHaveBeenCalledOnce();
    expect(bff.logoutCount()).toBe(1);
    bff.unregister();
  });

  it("retried session_inactive ends the session through the shared workflow", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(revoked())
      .mockResolvedValueOnce(
        Response.json({
          backendRevocation: "confirmed",
          localCleanup: "confirmed",
        }),
      );
    const redirect = vi.fn();
    const session = createPortalSession({
      fetch,
      getLocation: () => location,
      redirect,
    });

    const response = await session.fetch(
      "http://portal.test/api/v1/admin/users",
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      code: "session_inactive",
    });
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(fetch).toHaveBeenLastCalledWith("/api/auth/session", {
      credentials: "same-origin",
      method: "DELETE",
    });
    expect(redirect).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faudit%3Fpage%3D2%23event",
    );
  });

  it("returns an ordinary 403 from the replay without signing out", async () => {
    const forbidden = Response.json({ code: "forbidden" }, { status: 403 });
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(forbidden);
    const redirect = vi.fn();
    const session = createPortalSession({
      fetch,
      getLocation: () => location,
      redirect,
    });

    await expect(
      session.fetch("http://portal.test/api/v1/admin/audit-logs"),
    ).resolves.toBe(forbidden);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(redirect).not.toHaveBeenCalled();
    expect(isPortalSessionTerminating()).toBe(false);
  });
});

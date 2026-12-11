import { describe, expect, it, vi } from "vitest";
import {
  createBffSession,
  createBffSessionFetch,
  type BffSessionFetchOptions,
  type BrowserLocation,
} from "./bff-session-fetch";
import { isSessionRevocation } from "./session-expiry";

const location: BrowserLocation = {
  hash: "#security",
  origin: "http://portal.test",
  pathname: "/account",
  search: "?tab=profile",
};

function createSessionFetch(
  fetch: typeof globalThis.fetch,
  overrides: Partial<BffSessionFetchOptions> = {},
) {
  return createBffSessionFetch({
    authenticationPathPrefix: "/api/auth/",
    fetch,
    getLocation: () => location,
    redirect: vi.fn(),
    sessionPath: "/api/auth/session",
    signInPath: "/sign-in",
    ...overrides,
  });
}

describe("createBffSessionFetch", () => {
  it("refreshes and retries an eligible same-origin request", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const sessionFetch = createSessionFetch(fetch);

    await expect(
      sessionFetch("http://portal.test/api/account"),
    ).resolves.toMatchObject({ status: 200 });
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/auth/session/refresh", {
      credentials: "same-origin",
      method: "POST",
    });
  });

  it.each([
    "http://api.test/api/account",
    "http://portal.test/api/auth/session/refresh",
    "http://portal.test/sign-in",
    "http://[invalid",
  ])("does not refresh an excluded request: %s", async (url) => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const sessionFetch = createSessionFetch(fetch);

    await sessionFetch(url);

    expect(fetch).toHaveBeenCalledOnce();
  });

  it("logs out and retains the complete current destination on expiry", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const redirect = vi.fn();
    const sessionFetch = createSessionFetch(fetch, { redirect });

    await sessionFetch("http://portal.test/api/account");

    expect(fetch).toHaveBeenNthCalledWith(3, "/api/auth/session", {
      credentials: "same-origin",
      method: "DELETE",
    });
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faccount%3Ftab%3Dprofile%23security",
    );
  });

  it("redirects even when best-effort logout fails", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockRejectedValueOnce(new Error("logout unavailable"));
    const redirect = vi.fn();
    const sessionFetch = createSessionFetch(fetch, { redirect });

    await sessionFetch("http://portal.test/api/account");

    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faccount%3Ftab%3Dprofile%23security",
    );
  });

  it("does not nest returnTo when expiry happens on the sign-in page", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const redirect = vi.fn();
    const sessionFetch = createSessionFetch(fetch, {
      getLocation: () => ({
        ...location,
        pathname: "/sign-in",
        search: "?returnTo=%2Faccount",
      }),
      redirect,
    });

    await sessionFetch("http://portal.test/api/account");

    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });

  it("notifies a listener after a successful browser refresh only", async () => {
    const onSessionRefreshed = vi.fn();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const sessionFetch = createSessionFetch(fetch, { onSessionRefreshed });

    await sessionFetch("http://portal.test/api/account");
    expect(onSessionRefreshed).toHaveBeenCalledOnce();

    await sessionFetch("http://portal.test/api/account");
    expect(onSessionRefreshed).toHaveBeenCalledOnce();
  });

  it("keeps a refresh successful when its listener throws", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const redirect = vi.fn();
    const sessionFetch = createSessionFetch(fetch, {
      onSessionRefreshed: () => {
        throw new Error("listener failed");
      },
      redirect,
    });

    await expect(
      sessionFetch("http://portal.test/api/account"),
    ).resolves.toMatchObject({ status: 200 });
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("session revocation classification", () => {
  it.each([
    [403, { code: "session_inactive" }, true],
    [403, { code: "forbidden" }, false],
    [403, {}, false],
    [403, undefined, false],
    [401, { code: "session_inactive" }, false],
  ])(
    "status %i with %j is a revocation: %s",
    async (status, body, expected) => {
      const response =
        body === undefined
          ? new Response("<html>", { status })
          : Response.json(body, { status });

      await expect(isSessionRevocation(response)).resolves.toBe(expected);
    },
  );

  it("expires once and returns to sign-in on a revoked session", async () => {
    const redirect = vi.fn();
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) =>
      String(input) === "/api/auth/session"
        ? new Response(null, { status: 204 })
        : Response.json({ code: "session_inactive" }, { status: 403 }),
    );
    const sessionFetch = createSessionFetch(fetch, {
      redirect,
      shouldExpireResponse: isSessionRevocation,
    });

    await Promise.all([
      sessionFetch("http://portal.test/api/account"),
      sessionFetch("http://portal.test/api/orders"),
    ]);

    const urls = fetch.mock.calls.map(([input]) => String(input));
    expect(urls.filter((url) => url.endsWith("/refresh"))).toEqual([]);
    expect(urls.filter((url) => url === "/api/auth/session")).toHaveLength(1);
    expect(redirect).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faccount%3Ftab%3Dprofile%23security",
    );
  });
});

describe("termination ordering", () => {
  const options = {
    authenticationPathPrefix: "/api/auth/",
    getLocation: () => location,
    sessionPath: "/api/auth/session",
    shouldExpireResponse: isSessionRevocation,
    signInPath: "/sign-in",
  };

  /** Refresh answers are held until released; `/revoked` is revoked. */
  function heldRefreshFetch() {
    const events: string[] = [];
    let releaseRefresh: () => void = () => undefined;
    const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
      const url = String(input);
      if (url === "/api/auth/session/refresh") {
        events.push("refresh:sent");
        await new Promise<void>((resolve) => {
          releaseRefresh = resolve;
        });
        events.push("refresh:answered");
        return new Response(null, { status: 204 });
      }
      if (url === "/api/auth/session" && init?.method === "DELETE") {
        events.push("logout");
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/revoked")) {
        return Response.json({ code: "session_inactive" }, { status: 403 });
      }
      events.push(`request:${new URL(url).pathname}`);
      return new Response(null, { status: 401 });
    });
    return { events, fetch, release: () => releaseRefresh() };
  }

  it("clears cookies only after a refresh in flight has answered", async () => {
    const held = heldRefreshFetch();
    const redirect = vi.fn();
    const onSessionRefreshed = vi.fn();
    const session = createBffSession({
      ...options,
      fetch: held.fetch,
      onSessionRefreshed,
      redirect,
    });

    const expired = session.fetch("http://portal.test/api/account");
    await vi.waitFor(() => expect(held.events).toContain("refresh:sent"));
    const revoked = session.fetch("http://portal.test/api/revoked");
    await vi.waitFor(() => expect(session.isTerminating()).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(held.events).not.toContain("logout");

    held.release();
    await Promise.all([expired, revoked]);

    expect(held.events).toEqual([
      "request:/api/account",
      "refresh:sent",
      "refresh:answered",
      "logout",
    ]);
    expect(onSessionRefreshed).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledOnce();
  });

  it("delegates expiry, with the sign-in destination, to the application", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json({ code: "session_inactive" }, { status: 403 }),
    );
    const redirect = vi.fn();
    const onSessionExpired = vi.fn();
    const session = createBffSession({
      ...options,
      fetch,
      onSessionExpired,
      redirect,
    });

    await session.fetch("http://portal.test/api/account");

    expect(onSessionExpired).toHaveBeenCalledOnce();
    expect(onSessionExpired).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faccount%3Ftab%3Dprofile%23security",
    );
    expect(session.isTerminating()).toBe(true);
    // The application owns logout and navigation.
    expect(fetch).toHaveBeenCalledOnce();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("expires once when the replay after a refresh answers session_inactive", async () => {
    const redirect = vi.fn();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        Response.json({ code: "session_inactive" }, { status: 403 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const sessionFetch = createBffSessionFetch({
      ...options,
      fetch,
      redirect,
    });

    const response = await sessionFetch("http://portal.test/api/account");

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      code: "session_inactive",
    });
    const urls = fetch.mock.calls.map(([input]) => String(input));
    expect(urls.filter((url) => url.endsWith("/refresh"))).toHaveLength(1);
    expect(fetch).toHaveBeenLastCalledWith("/api/auth/session", {
      credentials: "same-origin",
      method: "DELETE",
    });
    expect(redirect).toHaveBeenCalledOnce();
  });
});

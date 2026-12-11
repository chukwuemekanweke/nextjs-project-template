import { describe, expect, it, vi } from "vitest";
import {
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

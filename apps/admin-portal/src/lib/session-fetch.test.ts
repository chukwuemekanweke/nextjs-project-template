import { describe, expect, it, vi } from "vitest";
import { createPortalSessionFetch } from "./session-fetch";

const location = {
  hash: "#event",
  origin: "http://portal.test",
  pathname: "/audit",
  search: "?page=2",
};

describe("createPortalSessionFetch", () => {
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
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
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
});

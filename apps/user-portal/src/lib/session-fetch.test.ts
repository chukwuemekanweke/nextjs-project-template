import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetPortalSessionTermination } from "./logout";
import { createPortalSession, createPortalSessionFetch } from "./session-fetch";

beforeEach(() => resetPortalSessionTermination());

const location = {
  hash: "#security",
  origin: "http://portal.test",
  pathname: "/account",
  search: "?tab=profile",
};

describe("createPortalSessionFetch", () => {
  it.each([
    location.pathname,
    ...[
      "/sign-in",
      "/sign-in/two-factor",
      "/register",
      "/forgot-password",
      "/confirm-email",
    ],
  ])("reconciles stored termination safely at %s", async (pathname) => {
    const redirect = vi.fn();
    const fetch = vi.fn(async () => Response.json({ private: true }));
    const stored = JSON.stringify({
      generation: 0,
      lifecycleId: "ended",
      terminating: true,
      outcome: { backendRevocation: "unconfirmed", localCleanup: "confirmed" },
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
  });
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
        sessionFetch("http://portal.test/api/profile"),
      ).resolves.toMatchObject({
        status: 200,
      });
      expect(fetch).toHaveBeenCalledTimes(3);
    },
  );

  it("leaves a domain 401 code with the caller", async () => {
    const rejected = Response.json(
      { code: "incorrect_current_password", status: 401 },
      { status: 401 },
    );
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(rejected);
    const redirect = vi.fn();
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect,
    });

    await expect(sessionFetch("http://portal.test/api/profile")).resolves.toBe(
      rejected,
    );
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
      sessionFetch("http://portal.test/api/account"),
    ).resolves.toMatchObject({ status: 200 });
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/auth/session/refresh", {
      credentials: "same-origin",
      method: "POST",
    });
  });

  it("refreshes and retries the password-change BFF request", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect: vi.fn(),
    });

    await expect(
      sessionFetch("http://portal.test/api/security/password", {
        body: JSON.stringify({
          confirmNewPassword: "NewPassword2!",
          currentPassword: "CurrentPassword1!",
          newPassword: "NewPassword2!",
        }),
        method: "PUT",
      }),
    ).resolves.toMatchObject({ status: 204 });
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/auth/session/refresh", {
      credentials: "same-origin",
      method: "POST",
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it.each([
    "http://api.test/api/account",
    "http://portal.test/api/auth/registrations",
    "/api/auth/registrations",
    "http://portal.test/api/auth/session/refresh",
    "http://portal.test/sign-in",
  ])("does not refresh an excluded request: %s", async (url) => {
    const redirect = vi.fn();
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect,
    });

    await sessionFetch(url);
    expect(redirect).not.toHaveBeenCalled();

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

    await sessionFetch("http://portal.test/api/account");

    expect(fetch).toHaveBeenNthCalledWith(3, "/api/auth/session", {
      credentials: "same-origin",
      method: "DELETE",
    });
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faccount%3Ftab%3Dprofile%23security",
    );
  });

  it("keeps an invalid two-factor proof retryable without signing out", async () => {
    const response = Response.json(
      { code: "invalid_two_factor_code" },
      { status: 401 },
    );
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response);
    const redirect = vi.fn();
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect,
    });

    await expect(
      sessionFetch(
        "http://portal.test/api/security/two-factor/recovery-codes",
        { method: "POST" },
      ),
    ).resolves.toBe(response);
    expect(fetch).toHaveBeenCalledOnce();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("terminates an explicitly revoked session without refreshing", async () => {
    const revoked = Response.json(
      { code: "session_inactive" },
      { status: 403 },
    );
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(revoked)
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

    await expect(sessionFetch("http://portal.test/api/account")).resolves.toBe(
      revoked,
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).not.toHaveBeenCalledWith(
      "/api/auth/session/refresh",
      expect.anything(),
    );
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?returnTo=%2Faccount%3Ftab%3Dprofile%23security",
    );
  });

  it("terminates when the replay reports session revocation", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        Response.json({ code: "session_inactive" }, { status: 403 }),
      )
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

    await sessionFetch("http://portal.test/api/account");

    expect(fetch).toHaveBeenCalledTimes(4);
    expect(redirect).toHaveBeenCalledOnce();
  });

  it("returns an ordinary permission 403 without terminating", async () => {
    const forbidden = Response.json({ code: "forbidden" }, { status: 403 });
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(forbidden);
    const redirect = vi.fn();
    const sessionFetch = createPortalSessionFetch({
      fetch,
      getLocation: () => location,
      redirect,
    });

    await expect(sessionFetch("http://portal.test/api/account")).resolves.toBe(
      forbidden,
    );
    expect(fetch).toHaveBeenCalledOnce();
    expect(redirect).not.toHaveBeenCalled();
  });
});

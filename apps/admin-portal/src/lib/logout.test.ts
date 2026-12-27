import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isPortalSessionTerminating,
  logoutPortalSession,
  registerPrivateData,
  resetPortalSessionTermination,
  subscribePortalSessionTermination,
} from "./logout";

const signedOut = () =>
  Response.json({ backendRevocation: "confirmed", localCleanup: "confirmed" });

function deferred<T = void>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

afterEach(() => {
  resetPortalSessionTermination();
});

describe("logoutPortalSession", () => {
  it("terminates the backend session, clears private data, and opens sign-in", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(signedOut());
    const cancelPrivateRequests = vi.fn().mockResolvedValue(undefined);
    const clearPrivateData = vi.fn();
    const redirect = vi.fn();

    await logoutPortalSession({
      cancelPrivateRequests,
      clearPrivateData,
      fetch,
      redirect,
    });

    expect(cancelPrivateRequests).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith("/api/auth/session", {
      credentials: "same-origin",
      method: "DELETE",
    });
    expect(clearPrivateData).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });

  it.each([
    new Response(null, { status: 503 }),
    new TypeError("Network unavailable"),
  ])(
    "finishes local logout but reports an unconfirmed sign-out when the BFF logout fails (%s)",
    async (result) => {
      const fetch = vi.fn<typeof globalThis.fetch>();
      if (result instanceof Response) {
        fetch.mockResolvedValue(result);
      } else {
        fetch.mockRejectedValue(result);
      }
      const clearPrivateData = vi.fn();
      const redirect = vi.fn();

      await logoutPortalSession({
        cancelPrivateRequests: vi
          .fn()
          .mockRejectedValue(new Error("Cancelled")),
        clearPrivateData,
        fetch,
        redirect,
      });

      expect(clearPrivateData).toHaveBeenCalledOnce();
      expect(redirect).toHaveBeenCalledOnce();
      expect(redirect).toHaveBeenCalledWith(
        "/sign-in?notice=sign_out_unconfirmed",
      );
    },
  );

  it("keeps the session-expiry destination, adding the notice only on failure", async () => {
    const redirect = vi.fn();
    await logoutPortalSession({
      fetch: vi.fn<typeof globalThis.fetch>().mockResolvedValue(signedOut()),
      redirect,
      signInDestination: "/sign-in?returnTo=%2Fusers%3Fpage%3D2",
    });
    expect(redirect).toHaveBeenLastCalledWith(
      "/sign-in?returnTo=%2Fusers%3Fpage%3D2",
    );

    resetPortalSessionTermination();
    await logoutPortalSession({
      fetch: vi
        .fn<typeof globalThis.fetch>()
        .mockRejectedValue(new TypeError("offline")),
      redirect,
      signInDestination: "/sign-in?returnTo=%2Fusers%3Fpage%3D2",
    });
    expect(redirect).toHaveBeenLastCalledWith(
      "/sign-in?returnTo=%2Fusers%3Fpage%3D2&notice=sign_out_unconfirmed",
    );
  });

  it("opens sign-in with the reason when the portal ended the session", async () => {
    const redirect = vi.fn();

    await logoutPortalSession({
      cancelPrivateRequests: vi.fn().mockResolvedValue(undefined),
      clearPrivateData: vi.fn(),
      fetch: vi.fn<typeof globalThis.fetch>().mockResolvedValue(signedOut()),
      reason: "admin_access_revoked",
      redirect,
    });

    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?notice=admin_access_revoked",
    );
  });

  it("shares one logout between concurrent callers", async () => {
    const logout = deferred<Response>();
    const fetch = vi.fn<typeof globalThis.fetch>(() => logout.promise);
    const redirect = vi.fn();
    const options = {
      cancelPrivateRequests: vi.fn().mockResolvedValue(undefined),
      clearPrivateData: vi.fn(),
      fetch,
      redirect,
    };

    const first = logoutPortalSession({
      ...options,
      reason: "admin_access_revoked",
    });
    const second = logoutPortalSession(options);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    logout.resolve(signedOut());
    await Promise.all([first, second]);

    expect(fetch).toHaveBeenCalledOnce();
    expect(options.cancelPrivateRequests).toHaveBeenCalledOnce();
    expect(options.clearPrivateData).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?notice=admin_access_revoked",
    );
  });

  it("lets a later trigger with a reason decide the notice of a shared termination", async () => {
    const logout = deferred<Response>();
    const fetch = vi.fn<typeof globalThis.fetch>(() => logout.promise);
    const redirect = vi.fn();

    // A session expiry starts first; eligibility revocation joins it.
    const expiry = logoutPortalSession({
      fetch,
      redirect,
      signInDestination: "/sign-in?returnTo=%2Fusers",
    });
    const revocation = logoutPortalSession({
      fetch,
      reason: "admin_access_revoked",
      redirect,
    });
    logout.resolve(signedOut());
    await Promise.all([expiry, revocation]);

    expect(fetch).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?notice=admin_access_revoked",
    );
  });

  it("marks the session terminating at once and logs out only after a refresh in flight", async () => {
    const refresh = deferred();
    const events: string[] = [];
    const listener = vi.fn();
    const unsubscribe = subscribePortalSessionTermination(listener);

    const termination = logoutPortalSession({
      beginTermination: () => {
        events.push("terminating");
        return refresh.promise.then(() => {
          events.push("refresh settled");
        });
      },
      cancelPrivateRequests: async () => {
        events.push("cancelled");
      },
      clearPrivateData: () => events.push("cleared"),
      fetch: vi.fn<typeof globalThis.fetch>(async () => {
        events.push("logout");
        return signedOut();
      }),
      redirect: () => events.push("redirect"),
    });

    // Synchronously: refreshes stopped first and subscribers told.
    expect(events[0]).toBe("terminating");
    expect(isPortalSessionTerminating()).toBe(true);
    expect(listener).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(events).toContain("cancelled"));
    expect(events).not.toContain("logout");

    refresh.resolve();
    await termination;
    unsubscribe();

    expect(events).toEqual([
      "terminating",
      "cancelled",
      "refresh settled",
      "logout",
      "cleared",
      "redirect",
    ]);
  });

  it("uses the registered private data handlers when a trigger has none", async () => {
    const handlers = {
      cancelPrivateRequests: vi.fn().mockResolvedValue(undefined),
      clearPrivateData: vi.fn(),
    };
    const unregister = registerPrivateData(handlers);

    await logoutPortalSession({
      fetch: vi.fn<typeof globalThis.fetch>().mockResolvedValue(signedOut()),
      redirect: vi.fn(),
    });
    unregister();

    expect(handlers.cancelPrivateRequests).toHaveBeenCalledOnce();
    expect(handlers.clearPrivateData).toHaveBeenCalledOnce();
  });

  it("still redirects when clearing private data throws", async () => {
    const redirect = vi.fn();

    await logoutPortalSession({
      clearPrivateData: () => {
        throw new Error("cache unavailable");
      },
      fetch: vi.fn<typeof globalThis.fetch>().mockResolvedValue(signedOut()),
      redirect,
    });

    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });

  it("stays terminated (no second logout or redirect) until a new session resumes", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(signedOut());
    const redirect = vi.fn();

    await logoutPortalSession({ fetch, redirect });
    await logoutPortalSession({ fetch, redirect });
    expect(fetch).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledOnce();

    resetPortalSessionTermination();
    expect(isPortalSessionTerminating()).toBe(false);
    await logoutPortalSession({ fetch, redirect });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(redirect).toHaveBeenCalledTimes(2);
  });

  it("cleans up a remote-tab termination without repeating BFF logout", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const clearPrivateData = vi.fn();
    const redirect = vi.fn();

    await logoutPortalSession({
      cancelPrivateRequests: vi.fn().mockResolvedValue(undefined),
      clearPrivateData,
      fetch,
      redirect,
      signInDestination: "/sign-in?returnTo=%2Faudit",
      skipBffLogout: true,
      coordinateLogout: async () => ({
        backendRevocation: "confirmed",
        localCleanup: "confirmed",
      }),
    });

    expect(fetch).not.toHaveBeenCalled();
    expect(clearPrivateData).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith("/sign-in?returnTo=%2Faudit");
  });
});
it("shows access removal and failed logout together", async () => {
  const redirect = vi.fn();
  await logoutPortalSession({
    reason: "admin_access_revoked",
    redirect,
    fetch: vi.fn().mockRejectedValue(Error()),
  });
  expect(redirect).toHaveBeenCalledWith(
    "/sign-in?notice=admin_revoked_logout_unconfirmed",
  );
});

it("does not clear or redirect a new session after an obsolete logout", async () => {
  const response = deferred<Response>();
  const started = deferred<void>();
  const redirect = vi.fn();
  const clearPrivateData = vi.fn();
  const pending = logoutPortalSession({
    redirect,
    clearPrivateData,
    fetch: async () => {
      started.resolve();
      return response.promise;
    },
  });
  await started.promise;
  resetPortalSessionTermination();
  response.resolve(signedOut());
  await pending;
  expect(clearPrivateData).not.toHaveBeenCalled();
  expect(redirect).not.toHaveBeenCalled();
});

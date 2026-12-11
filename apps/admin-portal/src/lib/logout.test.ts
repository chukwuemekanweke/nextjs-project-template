import { describe, expect, it, vi } from "vitest";
import { logoutPortalSession } from "./logout";

describe("logoutPortalSession", () => {
  it("terminates the backend session, clears private data, and opens sign-in", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 204 }));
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
    new Response(null, { status: 401 }),
    new TypeError("Network unavailable"),
  ])("finishes local logout when backend termination fails", async (result) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    if (result instanceof Response) {
      fetch.mockResolvedValue(result);
    } else {
      fetch.mockRejectedValue(result);
    }
    const clearPrivateData = vi.fn();
    const redirect = vi.fn();

    await logoutPortalSession({
      cancelPrivateRequests: vi.fn().mockRejectedValue(new Error("Cancelled")),
      clearPrivateData,
      fetch,
      redirect,
    });

    expect(clearPrivateData).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });

  it("opens sign-in with the reason when the portal ended the session", async () => {
    const redirect = vi.fn();

    await logoutPortalSession({
      cancelPrivateRequests: vi.fn().mockResolvedValue(undefined),
      clearPrivateData: vi.fn(),
      fetch: vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValue(new Response(null, { status: 204 })),
      reason: "admin_access_revoked",
      redirect,
    });

    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?notice=admin_access_revoked",
    );
  });

  it("shares one logout between concurrent callers", async () => {
    let finishLogout: (response: Response) => void = () => undefined;
    const fetch = vi.fn<typeof globalThis.fetch>(
      () =>
        new Promise<Response>((resolve) => {
          finishLogout = resolve;
        }),
    );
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
    finishLogout(new Response(null, { status: 204 }));
    await Promise.all([first, second]);

    expect(fetch).toHaveBeenCalledOnce();
    expect(options.clearPrivateData).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?notice=admin_access_revoked",
    );
  });
});

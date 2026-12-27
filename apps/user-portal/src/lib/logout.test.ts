import { beforeEach, describe, expect, it, vi } from "vitest";
import { logoutPortalSession, resetPortalSessionTermination } from "./logout";

beforeEach(() => resetPortalSessionTermination());

describe("logoutPortalSession", () => {
  it("terminates the backend session, clears private data, and opens sign-in", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        backendRevocation: "confirmed",
        localCleanup: "confirmed",
      }),
    );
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
    expect(redirect).toHaveBeenCalledWith(
      "/sign-in?notice=sign_out_unconfirmed",
    );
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
      signInDestination: "/sign-in?returnTo=%2Fbilling",
      skipBffLogout: true,
      coordinateLogout: async () => ({
        backendRevocation: "confirmed",
        localCleanup: "confirmed",
      }),
    });

    expect(fetch).not.toHaveBeenCalled();
    expect(clearPrivateData).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith("/sign-in?returnTo=%2Fbilling");
  });
});

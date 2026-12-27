import { afterEach, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

const authenticate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/session-fetch", () => ({
  coordinateAuthentication: authenticate,
  protectAuthenticationContinuation: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  authenticate.mockReset();
});

it("releases a mounted Google submission after queued lifecycle cancellation", async () => {
  const { GoogleAuthenticationButton } =
    await import("./google-authentication-button");
  const initialize =
    vi.fn<
      (options: { callback: (value: { credential: string }) => void }) => void
    >();
  const pending = vi.fn();
  const onOutcome = vi.fn();
  const onError = vi.fn();
  vi.stubGlobal("google", {
    accounts: { id: { initialize, renderButton: vi.fn(), cancel: vi.fn() } },
  });
  const fetch = vi.fn(async () => Response.json({ nonce: "test" }));
  vi.stubGlobal("fetch", fetch);
  function deferred() {
    let reject!: (error: unknown) => void;
    const promise = new Promise<void>((_, fail) => {
      reject = fail;
    });
    return { promise, reject };
  }
  const queued = deferred();
  authenticate.mockReturnValueOnce(queued.promise);
  const screen = await render(
    <GoogleAuthenticationButton
      clientId="test"
      onPendingChange={pending}
      onError={onError}
      onOutcome={onOutcome}
    />,
  );
  await screen.getByText("Load identity").click();
  const start = screen.getByText("Continue with Google");
  await start.click();
  await expect.poll(() => initialize.mock.calls.length).toBe(1);
  initialize.mock.calls[0]![0].callback({ credential: "test" });
  await expect.poll(() => pending.mock.lastCall?.[0]).toBe(true);
  queued.reject(new DOMException("Session replaced", "AbortError"));
  await expect.element(start).toBeEnabled();
  expect(pending).toHaveBeenLastCalledWith(false);
  expect(onOutcome).not.toHaveBeenCalled();
  await start.click();
  await expect.poll(() => initialize.mock.calls.length).toBe(2);
  expect(fetch).toHaveBeenCalledTimes(2);
  initialize.mock.calls[0]![0].callback({ credential: "stale" });
  expect(authenticate).toHaveBeenCalledOnce();
  const second = deferred();
  authenticate.mockReturnValueOnce(second.promise);
  initialize.mock.calls[1]![0].callback({ credential: "test" });
  await screen.unmount();
  second.reject(new Error("disposed"));
  await Promise.resolve();
  expect(onError).not.toHaveBeenCalled();
  expect(onOutcome).not.toHaveBeenCalled();
});

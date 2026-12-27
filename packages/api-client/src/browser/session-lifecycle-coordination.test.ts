import { describe, expect, it, vi } from "vitest";
import { createBrowserSessionLifecycleCoordinator } from "./session-lifecycle-coordination";

function sharedEnvironment() {
  const values = new Map<string, string>();
  const channels = new Map<string, Set<(event: unknown) => void>>();
  const queues = new Map<string, Promise<unknown>>();
  let nextId = 0;
  return {
    createChannel: (name: string) => ({
      close: () => undefined,
      postMessage: (event: unknown) => {
        for (const listener of channels.get(name) ?? []) listener(event);
      },
      subscribe: (listener: (event: never) => void) => {
        const listeners = channels.get(name) ?? new Set();
        listeners.add(listener as (event: unknown) => void);
        channels.set(name, listeners);
        return () => listeners.delete(listener as (event: unknown) => void);
      },
    }),
    locks: {
      request: async <T>(name: string, operation: () => Promise<T>) => {
        const previous = queues.get(name) ?? Promise.resolve();
        let release: () => void = () => void 0;
        const current = new Promise<void>((resolve) => {
          release = resolve;
        });
        queues.set(
          name,
          previous.then(() => current),
        );
        await previous;
        try {
          return await operation();
        } finally {
          release();
        }
      },
    },
    randomId: () => `lifecycle-${++nextId}`,
    read: (key: string) => values.get(key) ?? null,
    write: (key: string, value: string) => values.set(key, value),
  };
}

describe("browser session lifecycle coordination", () => {
  it("performs one refresh when two tabs expire concurrently", async () => {
    const environment = sharedEnvironment();
    const first = createBrowserSessionLifecycleCoordinator("user", environment);
    const second = createBrowserSessionLifecycleCoordinator(
      "user",
      environment,
    );
    const snapshot = first.snapshot();
    const refresh = vi.fn().mockResolvedValue(true);

    await expect(
      Promise.all([
        first.coordinateRefresh(snapshot, refresh),
        second.coordinateRefresh(snapshot, refresh),
      ]),
    ).resolves.toEqual([true, true]);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("rechecks the generation after acquiring the refresh lock", async () => {
    const environment = sharedEnvironment();
    const first = createBrowserSessionLifecycleCoordinator("user", environment);
    const second = createBrowserSessionLifecycleCoordinator(
      "user",
      environment,
    );
    const stale = first.snapshot();
    await first.coordinateRefresh(stale, async () => true);
    const unnecessary = vi.fn().mockResolvedValue(true);

    await expect(second.coordinateRefresh(stale, unnecessary)).resolves.toBe(
      true,
    );
    expect(unnecessary).not.toHaveBeenCalled();
  });

  it("broadcasts termination only within the portal scope", () => {
    const environment = sharedEnvironment();
    const user = createBrowserSessionLifecycleCoordinator("user", environment);
    const otherUserTab = createBrowserSessionLifecycleCoordinator(
      "user",
      environment,
    );
    const admin = createBrowserSessionLifecycleCoordinator(
      "admin",
      environment,
    );
    const userEvent = vi.fn();
    const adminEvent = vi.fn();
    otherUserTab.subscribe(userEvent);
    admin.subscribe(adminEvent);

    user.beginTermination(user.snapshot());

    expect(userEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "terminating" }),
    );
    expect(adminEvent).not.toHaveBeenCalled();
  });

  it("rejects delayed work from a lifecycle replaced by sign-in", async () => {
    const coordinator = createBrowserSessionLifecycleCoordinator(
      "user",
      sharedEnvironment(),
    );
    const oldLifecycle = coordinator.snapshot();
    coordinator.beginNewLifecycle();
    const refresh = vi.fn().mockResolvedValue(true);

    expect(coordinator.isCurrent(oldLifecycle)).toBe(false);
    await expect(
      coordinator.coordinateRefresh(oldLifecycle, refresh),
    ).resolves.toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("retains safe same-tab behavior without locks or messaging", async () => {
    const values = new Map<string, string>();
    const coordinator = createBrowserSessionLifecycleCoordinator("user", {
      randomId: () => "local",
      read: (key) => values.get(key) ?? null,
      write: (key, value) => values.set(key, value),
    });

    await expect(
      coordinator.coordinateRefresh(coordinator.snapshot(), async () => true),
    ).resolves.toBe(true);
  });
});

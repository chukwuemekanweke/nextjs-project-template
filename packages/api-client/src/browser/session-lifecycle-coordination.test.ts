import { createRefreshCoordinator } from "./refresh-coordinated-fetch";
import { describe, expect, it, vi } from "vitest";
import { createBrowserSessionLifecycleCoordinator } from "./session-lifecycle-coordination";

function sharedEnvironment() {
  const values = new Map<string, string>();
  const channels = new Map<string, Set<(event: unknown) => void>>();
  const queues = new Map<string, Promise<unknown>>();
  let nextId = 0;
  return {
    createChannel: (name: string) => {
      let sender: ((event: unknown) => void) | undefined;
      return {
        close: () => undefined,
        postMessage: (event: unknown) => {
          for (const listener of channels.get(name) ?? [])
            if (listener !== sender) queueMicrotask(() => listener(event));
        },
        subscribe: (listener: (event: never) => void) => {
          const listeners = channels.get(name) ?? new Set();
          sender = listener as (event: unknown) => void;
          listeners.add(sender);
          channels.set(name, listeners);
          return () => listeners.delete(listener as (event: unknown) => void);
        },
      };
    },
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

  it("broadcasts termination only within the portal scope", async () => {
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

    await Promise.resolve();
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
it("waits for a refresh in another tab, suppresses queued refreshes and shares the logout outcome", async () => {
  const env = sharedEnvironment();
  const a = createBrowserSessionLifecycleCoordinator("user", env);
  const b = createBrowserSessionLifecycleCoordinator("user", env);
  const state = a.snapshot();
  const started = deferred<void>();
  const pending = deferred<boolean>();
  const refresh = a.coordinateRefresh(state, async () => {
    started.resolve();
    return pending.promise;
  });
  await started.promise;
  const queued = vi.fn().mockResolvedValue(true);
  const later = b.coordinateRefresh(state, queued);
  const logout = vi.fn().mockResolvedValue({
    localCleanup: "confirmed",
    backendRevocation: "unconfirmed",
  });
  b.beginTermination(state);
  const first = b.coordinateLogout(state, logout);
  const second = a.coordinateLogout(state, logout);
  const remote = a.coordinateLogout(state);
  expect(logout).not.toHaveBeenCalled();
  pending.resolve(true);
  expect(await Promise.all([refresh, later])).toEqual([false, false]);
  expect(queued).not.toHaveBeenCalled();
  expect(await Promise.all([first, second, remote])).toEqual(
    Array(3).fill({
      localCleanup: "confirmed",
      backendRevocation: "unconfirmed",
    }),
  );
  expect(logout).toHaveBeenCalledOnce();
});

it("recovers conservatively when the initiating tab disappears", async () => {
  vi.useFakeTimers();
  try {
    const session = createBrowserSessionLifecycleCoordinator(
      "user",
      sharedEnvironment(),
    );
    const state = session.snapshot();
    session.beginTermination(state);
    const remote = session.coordinateLogout(state);
    await vi.advanceTimersByTimeAsync(10000);
    await expect(remote).resolves.toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});

it("keeps a stable fallback when storage, channels and lock acquisition fail", async () => {
  const env = sharedEnvironment();
  const session = createBrowserSessionLifecycleCoordinator("user", {
    ...env,
    read: () => {
      throw Error();
    },
    write: () => {
      throw Error();
    },
    createChannel: () => {
      throw Error();
    },
    locks: {
      request: async () => {
        throw Error();
      },
    },
  });
  const state = session.snapshot();
  expect(session.snapshot()).toEqual(state);
  const refresh = vi.fn().mockResolvedValue(true);
  expect(await session.coordinateRefresh(state, refresh)).toBe(true);
  expect(refresh).toHaveBeenCalledOnce();
  expect(session.snapshot().generation).toBe(1);
});

it("does not publish stale refresh or logout completion after replacement", async () => {
  const env = sharedEnvironment();
  const a = createBrowserSessionLifecycleCoordinator("user", env);
  const b = createBrowserSessionLifecycleCoordinator("user", env);
  const state = a.snapshot();
  const started = deferred<void>();
  const finish = deferred<boolean>();
  const refresh = a.coordinateRefresh(state, async () => {
    started.resolve();
    return finish.promise;
  });
  await started.promise;
  a.beginTermination(state);
  const logout = vi.fn();
  const old = a.coordinateLogout(state, logout);
  b.beginNewLifecycle();
  finish.resolve(true);
  expect(await refresh).toBe(false);
  expect(await old).toBeUndefined();
  expect(logout).not.toHaveBeenCalled();
  expect(b.snapshot().generation).toBe(0);
  expect(b.isCurrent(b.snapshot())).toBe(true);
});
it("ignores stale replay classification and drops previous account data", async () => {
  const session = createRefreshCoordinator({
    coordination: createBrowserSessionLifecycleCoordinator(
      "user",
      sharedEnvironment(),
    ),
    fetch: vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 403 })),
    shouldRefreshRequest: () => true,
    refreshSession: async () => true,
    onSessionExpired: vi.fn(),
    shouldExpireResponse: async () => {
      started.resolve();
      return pending.promise;
    },
  });
  const started = deferred<void>();
  const pending = deferred<boolean>();
  const response = session.fetch("/api/account");
  await started.promise;
  session.resume();
  pending.resolve(true);
  await expect(response).rejects.toMatchObject({ name: "AbortError" });
  expect(session.isTerminating()).toBe(false);
});

it("reconciles a missed replacement and disposes browser listeners", () => {
  const env = sharedEnvironment();
  const stop = vi.fn();
  let focus = () => {};
  const a = createBrowserSessionLifecycleCoordinator("user", {
    ...env,
    createChannel: undefined,
    onResume: (fn) => {
      focus = fn;
      return stop;
    },
  });
  const b = createBrowserSessionLifecycleCoordinator("user", env);
  const listener = vi.fn();
  a.subscribe(listener);
  b.beginNewLifecycle();
  focus();
  focus();
  expect(listener).toHaveBeenCalledOnce();
  expect(listener).toHaveBeenCalledWith(
    expect.objectContaining({ type: "lifecycle_replaced" }),
  );
  a.dispose();
  expect(stop).toHaveBeenCalledOnce();
});
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function transport(
  coordination: ReturnType<typeof createBrowserSessionLifecycleCoordinator>,
) {
  const onRemoteTermination = vi.fn();
  const onLifecycleReplaced = vi.fn();
  const fetch = vi.fn(async () => Response.json({ private: true }));
  const session = createRefreshCoordinator({
    coordination,
    fetch,
    onLifecycleReplaced,
    onRemoteTermination,
    onSessionExpired: vi.fn(),
    refreshSession: async () => true,
    shouldRefreshRequest: () => true,
  });
  return { session, fetch, onRemoteTermination, onLifecycleReplaced };
}

it("does not let an outdated tab terminate the replacement found during logout", async () => {
  const env = sharedEnvironment();
  const a = transport(
    createBrowserSessionLifecycleCoordinator("user", {
      ...env,
      createChannel: undefined,
    }),
  );
  const b = createBrowserSessionLifecycleCoordinator("user", env);
  const notifications = vi.fn();
  b.subscribe(notifications);
  b.beginNewLifecycle();
  const replacement = b.snapshot();
  const logout = vi.fn(async () => undefined);
  await a.session.beginTermination();
  await a.session.coordinateLogout(logout);
  expect(a.onLifecycleReplaced).toHaveBeenCalledOnce();
  expect(b.isCurrent(replacement)).toBe(true);
  expect(notifications).not.toHaveBeenCalled();
  expect(logout).not.toHaveBeenCalled();
  expect(a.session.ownsTermination()).toBe(false);
});

it.each(["pending", "confirmed", "unconfirmed"])(
  "recognizes an existing %s termination when a protected tab starts",
  async (state) => {
    const env = sharedEnvironment();
    const a = createBrowserSessionLifecycleCoordinator("user", env);
    const snapshot = a.snapshot();
    a.beginTermination(snapshot);
    if (state !== "pending")
      await a.coordinateLogout(snapshot, async () =>
        state === "confirmed"
          ? { localCleanup: "confirmed", backendRevocation: "confirmed" }
          : undefined,
      );
    const b = transport(createBrowserSessionLifecycleCoordinator("user", env));
    b.session.reconcile();
    const request = b.session.fetch("/api/account");
    const result = await request.catch((error: unknown) => error);
    expect(b.onRemoteTermination).toHaveBeenCalledOnce();
    expect(b.session.isTerminating()).toBe(true);
    expect(result).toMatchObject({ name: "AbortError" });
    expect(b.fetch).not.toHaveBeenCalled();
    b.session.resume();
    expect((await b.session.fetch("/api/account")).status).toBe(200);
  },
);

it.each(["user", "admin"])(
  "preserves the %s MFA challenge under a queued logout",
  async (scope) => {
    const env = sharedEnvironment();
    const a = createBrowserSessionLifecycleCoordinator(scope, env);
    const b = createBrowserSessionLifecycleCoordinator(scope, env);
    const state = b.snapshot();
    const entered = deferred<void>();
    const response = deferred<void>();
    let challenge = false;
    const password = a.authenticate(async () => {
      entered.resolve();
      await response.promise;
      challenge = true;
      a.protectContinuation();
    });
    await entered.promise;
    b.beginTermination(state);
    const logout = vi.fn(async () => {
      challenge = false;
      return undefined;
    });
    const queued = b.coordinateLogout(state, logout);
    response.resolve();
    await password;
    expect(await queued).toEqual({
      localCleanup: "confirmed",
      backendRevocation: "unconfirmed",
    });
    expect(logout).not.toHaveBeenCalled();
    expect(challenge).toBe(true);
    expect(a.isCurrent(state)).toBe(false);
    await a.authenticate(async () => {
      expect(challenge).toBe(true);
      a.beginNewLifecycle();
    });
    expect(a.isCurrent(a.snapshot())).toBe(true);
  },
);
it.each([
  "{",
  "null",
  '{"lifecycleId":"bad","generation":-1,"terminating":true}',
  '{"lifecycleId":"bad","generation":0,"terminating":"yes"}',
])("ignores malformed storage and notification payloads %s", (value) => {
  const env = sharedEnvironment();
  let notify: (event: never) => void = () => undefined;
  const coordinator = createBrowserSessionLifecycleCoordinator("user", {
    ...env,
    createChannel: () => ({
      close: () => undefined,
      postMessage: () => undefined,
      subscribe: (listener) => {
        notify = listener;
        return () => undefined;
      },
    }),
  });
  const state = coordinator.snapshot();
  const listener = vi.fn();
  coordinator.subscribe(listener);
  env.write("template.session-lifecycle.user", value);
  notify(null as never);
  expect(coordinator.snapshot()).toEqual(state);
  expect(listener).not.toHaveBeenCalled();
});

it("does not repeat an operation that threw inside the lock", async () => {
  const session = createBrowserSessionLifecycleCoordinator(
    "user",
    sharedEnvironment(),
  );
  const attempt = vi.fn().mockRejectedValue(Error("refresh failed"));
  await expect(
    session.coordinateRefresh(session.snapshot(), attempt),
  ).rejects.toThrow("refresh failed");
  expect(attempt).toHaveBeenCalledOnce();
});

it("ignores delayed responses after a new sign-in", async () => {
  const pending = deferred<Response>();
  const expired = vi.fn();
  const refresh = vi.fn();
  const session = createRefreshCoordinator({
    coordination: createBrowserSessionLifecycleCoordinator(
      "user",
      sharedEnvironment(),
    ),
    fetch: () => pending.promise,
    shouldRefreshRequest: () => true,
    refreshSession: refresh,
    onSessionExpired: expired,
  });
  const old = session.fetch("/api/account");
  session.resume();
  pending.resolve(new Response(null, { status: 401 }));
  await expect(old).rejects.toMatchObject({ name: "AbortError" });
  expect(refresh).not.toHaveBeenCalled();
  expect(expired).not.toHaveBeenCalled();
});

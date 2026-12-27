import type { SessionLogoutResult } from "../authentication/logout-result";

export type LogoutOutcome = SessionLogoutResult | undefined;
export type LogoutOperation = () => Promise<LogoutOutcome>;

export interface SessionLifecycleSnapshot {
  generation: number;
  lifecycleId: string;
}

export type SessionLifecycleEvent =
  | ({ type: "refreshed" } & SessionLifecycleSnapshot)
  | { lifecycleId: string; type: "terminating" | "lifecycle_replaced" }
  | { lifecycleId: string; type: "terminated"; outcome: LogoutOutcome };

export interface SessionLifecycleCoordinator {
  beginNewLifecycle: () => void;
  protectContinuation: () => void;
  authenticate: <T>(operation: () => Promise<T>) => Promise<T>;
  beginTermination: (snapshot: SessionLifecycleSnapshot) => void;
  coordinateRefresh: (
    snapshot: SessionLifecycleSnapshot,
    refresh: () => Promise<boolean>,
  ) => Promise<boolean>;
  coordinateLogout: (
    snapshot: SessionLifecycleSnapshot,
    logout?: LogoutOperation,
  ) => Promise<LogoutOutcome>;
  owns: (snapshot: SessionLifecycleSnapshot) => boolean;
  dispose: () => void;
  isCurrent: (snapshot: SessionLifecycleSnapshot) => boolean;
  snapshot: () => SessionLifecycleSnapshot;
  subscribe: (listener: (event: SessionLifecycleEvent) => void) => () => void;
}

interface StoredLifecycle extends SessionLifecycleSnapshot {
  attempt?: string;
  terminating: boolean;
  outcome?: SessionLogoutResult | null;
}

interface LockManagerLike {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

interface BrowserCoordinationEnvironment {
  addStorageListener?: (
    key: string,
    listener: (value: string | null) => void,
  ) => () => void;
  createChannel?: (name: string) => {
    close: () => void;
    postMessage: (event: SessionLifecycleEvent) => void;
    subscribe: (listener: (event: SessionLifecycleEvent) => void) => () => void;
  };
  onResume?: (listener: () => void) => () => void;
  locks?: LockManagerLike;
  randomId: () => string;
  read: (key: string) => string | null;
  write: (key: string, value: string) => void;
}

const STORAGE_PREFIX = "template.session-lifecycle.";
const CHANNEL_PREFIX = "template-session-lifecycle-";

/**
 * Coordinates only non-sensitive lifecycle metadata. It is deliberately not
 * an authentication authority: cookies and backend session validation remain
 * authoritative. Web Locks prevent duplicate refresh-token rotation where
 * supported; without them the existing safe same-tab behavior is preserved.
 */
export function createBrowserSessionLifecycleCoordinator(
  scope: string,
  suppliedEnvironment?: BrowserCoordinationEnvironment,
): SessionLifecycleCoordinator {
  const environment = suppliedEnvironment ?? browserEnvironment();
  const key = `${STORAGE_PREFIX}${scope}`;
  const listeners = new Set<(event: SessionLifecycleEvent) => void>();
  const cleanup: (() => void)[] = [];
  let channel:
    | ReturnType<NonNullable<BrowserCoordinationEnvironment["createChannel"]>>
    | undefined;
  let memory: StoredLifecycle | undefined;
  let storageAvailable = true;

  function freshLifecycle(): StoredLifecycle {
    return {
      generation: 0,
      lifecycleId: environment.randomId(),
      terminating: false,
    };
  }

  function read(): StoredLifecycle {
    if (storageAvailable) {
      try {
        const raw = environment.read(key);
        const state = raw ? (JSON.parse(raw) as StoredLifecycle) : undefined;
        if (
          state &&
          typeof state.lifecycleId === "string" &&
          /^[a-zA-Z0-9_-]{1,100}$/.test(state.lifecycleId) &&
          Number.isSafeInteger(state.generation) &&
          state.generation >= 0 &&
          typeof state.terminating === "boolean" &&
          (state.attempt === undefined ||
            (state.terminating &&
              typeof state.attempt === "string" &&
              /^[a-zA-Z0-9_-]{1,100}$/.test(state.attempt))) &&
          (state.outcome === undefined ||
            (state.terminating &&
              (state.outcome === null ||
                (state.outcome.localCleanup === "confirmed" &&
                  ["confirmed", "already_inactive", "unconfirmed"].includes(
                    state.outcome.backendRevocation,
                  )))))
        ) {
          memory = state;
        }
      } catch {
        // Keep the last valid state when storage is unavailable or malformed.
      }
    }
    if (!memory) write(freshLifecycle());
    return memory!;
  }

  function write(value: StoredLifecycle): void {
    memory = value;
    try {
      environment.write(key, JSON.stringify(value));
    } catch {
      storageAvailable = false;
    }
  }

  let observed = read();
  function emit(event: SessionLifecycleEvent): void {
    observed = read();
    try {
      channel?.postMessage(event);
    } catch {
      // Storage events remain available.
    }
  }

  function notify(event: SessionLifecycleEvent): void {
    for (const listener of listeners) listener(event);
  }

  // Events are hints. Only the current validated record can change state.
  function reconcile(): void {
    const state = read();
    const previous = observed;
    observed = state;
    const { lifecycleId, generation } = state;
    if (previous.lifecycleId !== lifecycleId) {
      notify({ type: "lifecycle_replaced", lifecycleId });
    }
    if (state.terminating) {
      if (!previous.terminating || previous.lifecycleId !== lifecycleId)
        notify({ type: "terminating", lifecycleId });
      if (
        state.outcome !== undefined &&
        (previous.outcome === undefined || previous.lifecycleId !== lifecycleId)
      )
        notify({
          type: "terminated",
          lifecycleId,
          outcome: state.outcome ?? undefined,
        });
    } else if (
      previous.lifecycleId === lifecycleId &&
      generation > previous.generation
    ) {
      notify({ type: "refreshed", lifecycleId, generation });
    }
  }
  try {
    channel = environment.createChannel?.(CHANNEL_PREFIX + scope);
    if (channel) {
      cleanup.push(() => channel?.close(), channel.subscribe(reconcile));
    }
  } catch {
    // Storage events provide the fallback.
  }
  if (environment.addStorageListener)
    cleanup.push(environment.addStorageListener(key, reconcile));
  if (environment.onResume) cleanup.push(environment.onResume(reconcile));

  async function exclusive<T>(operation: () => Promise<T>): Promise<T> {
    if (!environment.locks) return operation();
    let entered = false;
    try {
      return await environment.locks.request(key, () => {
        entered = true;
        return operation();
      });
    } catch (error) {
      if (entered) throw error;
      return operation();
    }
  }

  async function performCoordinatedRefresh(
    snapshot: SessionLifecycleSnapshot,
    refresh: () => Promise<boolean>,
  ): Promise<boolean> {
    const current = read();
    if (current.lifecycleId !== snapshot.lifecycleId || current.terminating) {
      return false;
    }
    if (current.generation > snapshot.generation) return true;
    const succeeded = await refresh();
    const after = read();
    if (
      !succeeded ||
      after.lifecycleId !== snapshot.lifecycleId ||
      after.terminating
    ) {
      return false;
    }
    const refreshed = { ...after, generation: after.generation + 1 };
    write(refreshed);
    emit({ ...refreshed, type: "refreshed" });
    return true;
  }

  return {
    authenticate(operation) {
      const original = read();
      return exclusive(async () => {
        const current = read();
        if (
          current.lifecycleId !== original.lifecycleId ||
          current.attempt !== original.attempt
        )
          throw new DOMException("Session replaced", "AbortError");
        return operation();
      });
    },
    protectContinuation() {
      // Called inside the authentication lock after the BFF replaces the
      // session cookies with a challenge. The old session cannot be revoked
      // through DELETE without also clearing the new challenge.
      const current = read();
      const outcome = {
        localCleanup: "confirmed",
        backendRevocation: "unconfirmed",
      } as const;
      write({
        ...current,
        attempt: environment.randomId(),
        terminating: true,
        outcome,
      });
      emit({ type: "terminated", lifecycleId: current.lifecycleId, outcome });
    },
    beginNewLifecycle() {
      const state = freshLifecycle();
      write(state);
      emit({ type: "lifecycle_replaced", lifecycleId: state.lifecycleId });
    },
    beginTermination(snapshot) {
      const current = read();
      if (current.lifecycleId !== snapshot.lifecycleId || current.terminating) {
        return;
      }
      write({ ...current, terminating: true });
      emit({ lifecycleId: current.lifecycleId, type: "terminating" });
    },
    coordinateRefresh(snapshot, refresh) {
      const operation = () => performCoordinatedRefresh(snapshot, refresh);
      return exclusive(operation);
    },
    owns(snapshot) {
      return read().lifecycleId === snapshot.lifecycleId;
    },
    async coordinateLogout(snapshot, logout) {
      const current = () => read().lifecycleId === snapshot.lifecycleId;
      if (!current()) return undefined;
      if (logout) {
        return exclusive(async () => {
          const state = read();
          if (!current() || !state.terminating) return undefined;
          if (state.outcome !== undefined) return state.outcome ?? undefined;
          const result = await logout().catch(() => undefined);
          if (!current()) return undefined;
          write({ ...state, outcome: result ?? null });
          emit({
            type: "terminated",
            lifecycleId: state.lifecycleId,
            outcome: result,
          });
          return result;
        });
      }
      if (read().outcome !== undefined) return read().outcome ?? undefined;
      return new Promise<LogoutOutcome>((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          listeners.delete(check);
          resolve(current() ? (read().outcome ?? undefined) : undefined);
        };
        const check = () => {
          if (!current() || read().outcome !== undefined) finish();
        };
        const timer = setTimeout(finish, 10000);
        listeners.add(check);
        check();
      });
    },
    dispose() {
      for (const stop of cleanup.splice(0)) stop();
      listeners.clear();
    },
    isCurrent(snapshot) {
      const current = read();
      return (
        !current.terminating && current.lifecycleId === snapshot.lifecycleId
      );
    },
    snapshot() {
      reconcile();
      const { generation, lifecycleId } = read();
      return { generation, lifecycleId };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function browserEnvironment(): BrowserCoordinationEnvironment {
  const memory = new Map<string, string>();
  let storage: Storage | undefined;
  let locks: LockManagerLike | undefined;
  if (typeof window !== "undefined") {
    try {
      storage = window.localStorage;
    } catch {
      /* Restricted storage. */
    }
    try {
      locks = navigator.locks as LockManagerLike | undefined;
    } catch {
      /* Restricted locks. */
    }
  }
  return {
    addStorageListener:
      typeof window === "undefined"
        ? undefined
        : (key, listener) => {
            const handler = (event: StorageEvent) => {
              if (event.key === key) listener(event.newValue);
            };
            addEventListener("storage", handler);
            return () => removeEventListener("storage", handler);
          },
    createChannel:
      typeof window === "undefined" || typeof BroadcastChannel === "undefined"
        ? undefined
        : (name) => {
            const channel = new BroadcastChannel(name);
            return {
              close: () => channel.close(),
              postMessage: (event) => channel.postMessage(event),
              subscribe: (listener) => {
                const handler = (event: MessageEvent<SessionLifecycleEvent>) =>
                  listener(event.data);
                channel.addEventListener("message", handler);
                return () => channel.removeEventListener("message", handler);
              },
            };
          },
    locks,
    onResume:
      typeof window === "undefined"
        ? undefined
        : (listener) => {
            window.addEventListener("pageshow", listener);
            window.addEventListener("focus", listener);
            document.addEventListener("visibilitychange", listener);
            return () => {
              window.removeEventListener("pageshow", listener);
              window.removeEventListener("focus", listener);
              document.removeEventListener("visibilitychange", listener);
            };
          },
    randomId: () =>
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    read: (key) => (storage ? storage.getItem(key) : (memory.get(key) ?? null)),
    write: (key, value) => {
      memory.set(key, value);
      storage?.setItem(key, value);
    },
  };
}

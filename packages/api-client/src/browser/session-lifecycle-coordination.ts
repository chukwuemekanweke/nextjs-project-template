export interface SessionLifecycleSnapshot {
  generation: number;
  lifecycleId: string;
}

export type SessionLifecycleEvent =
  | ({ type: "refreshed" } & SessionLifecycleSnapshot)
  | { lifecycleId: string; type: "terminating" };

export interface SessionLifecycleCoordinator {
  beginNewLifecycle: () => void;
  beginTermination: (snapshot: SessionLifecycleSnapshot) => void;
  coordinateRefresh: (
    snapshot: SessionLifecycleSnapshot,
    refresh: () => Promise<boolean>,
  ) => Promise<boolean>;
  isCurrent: (snapshot: SessionLifecycleSnapshot) => boolean;
  snapshot: () => SessionLifecycleSnapshot;
  subscribe: (listener: (event: SessionLifecycleEvent) => void) => () => void;
}

interface StoredLifecycle extends SessionLifecycleSnapshot {
  terminating: boolean;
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
  const channel = environment.createChannel?.(`${CHANNEL_PREFIX}${scope}`);

  function freshLifecycle(): StoredLifecycle {
    return {
      generation: 0,
      lifecycleId: environment.randomId(),
      terminating: false,
    };
  }

  function read(): StoredLifecycle {
    try {
      const value = environment.read(key);
      if (value) {
        const parsed = JSON.parse(value) as Partial<StoredLifecycle>;
        if (
          typeof parsed.lifecycleId === "string" &&
          typeof parsed.generation === "number" &&
          typeof parsed.terminating === "boolean"
        ) {
          return parsed as StoredLifecycle;
        }
      }
    } catch {
      // Corrupt or unavailable storage falls back to this tab's lifecycle.
    }
    const created = freshLifecycle();
    write(created);
    return created;
  }

  function write(value: StoredLifecycle): void {
    try {
      environment.write(key, JSON.stringify(value));
    } catch {
      // Storage is an optional notification fallback, never an authority.
    }
  }

  function emit(event: SessionLifecycleEvent): void {
    try {
      channel?.postMessage(event);
    } catch {
      // Same-tab lifecycle handling must continue if messaging is unavailable.
    }
  }

  function notify(event: SessionLifecycleEvent): void {
    for (const listener of listeners) listener(event);
  }

  channel?.subscribe(notify);
  environment.addStorageListener?.(key, (value) => {
    if (!value) return;
    try {
      const state = JSON.parse(value) as StoredLifecycle;
      notify(
        state.terminating
          ? { lifecycleId: state.lifecycleId, type: "terminating" }
          : { ...state, type: "refreshed" },
      );
    } catch {
      // Ignore unrelated or malformed storage notifications.
    }
  });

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
    beginNewLifecycle() {
      write(freshLifecycle());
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
      return environment.locks
        ? environment.locks.request(`${key}.refresh`, operation)
        : operation();
    },
    isCurrent(snapshot) {
      const current = read();
      return (
        !current.terminating && current.lifecycleId === snapshot.lifecycleId
      );
    },
    snapshot() {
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
  const storage =
    typeof localStorage === "undefined" ? undefined : localStorage;
  return {
    addStorageListener:
      typeof addEventListener === "undefined"
        ? undefined
        : (key, listener) => {
            const handler = (event: StorageEvent) => {
              if (event.key === key) listener(event.newValue);
            };
            addEventListener("storage", handler);
            return () => removeEventListener("storage", handler);
          },
    createChannel:
      typeof BroadcastChannel === "undefined"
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
    locks:
      typeof navigator === "undefined"
        ? undefined
        : (navigator.locks as LockManagerLike | undefined),
    randomId: () =>
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    read: (key) => storage?.getItem(key) ?? memory.get(key) ?? null,
    write: (key, value) => {
      memory.set(key, value);
      storage?.setItem(key, value);
    },
  };
}

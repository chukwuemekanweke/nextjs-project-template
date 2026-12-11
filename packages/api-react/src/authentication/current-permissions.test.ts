import { ApiError } from "@template/api-client";
import type { AuthenticationClient } from "@template/api-client/authentication";
import {
  environmentManager,
  focusManager,
  onlineManager,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  assignAdminUserRoleMutationOptions,
  removeAdminUserRoleMutationOptions,
} from "../admin-users";
import { createApiQueryClient } from "../query-client";
import {
  authenticationKeys,
  CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS,
  CURRENT_PERMISSIONS_STALE_TIME_MS,
  currentPermissionsQueryOptions,
  invalidateCurrentPermissions,
  logoutMutationOptions,
} from ".";

/*
 * The caller's permissions run through real TanStack Query observers and
 * the project's query client defaults, not mocked hook results.
 */

const administrator = {
  isAdminPortalEligible: true,
  permissions: ["audit.read", "users.read"],
  roles: ["Administrator"],
};
const supportAgent = {
  isAdminPortalEligible: true,
  permissions: ["users.read"],
  roles: ["SupportAgent"],
};

function authenticationClient(
  getCurrentPermissions: AuthenticationClient["getCurrentPermissions"],
) {
  return { getCurrentPermissions } as unknown as AuthenticationClient;
}

function observe(queryClient: QueryClient, client: AuthenticationClient) {
  const observer = new QueryObserver(
    queryClient,
    currentPermissionsQueryOptions(client),
  );
  const unsubscribe = observer.subscribe(() => undefined);
  return { observer, unsubscribe };
}

/** Mounted as `QueryClientProvider` mounts it: focus/online listeners on. */
function mountedQueryClient() {
  const queryClient = createApiQueryClient();
  queryClient.mount();
  mounted.push(queryClient);
  return queryClient;
}
const mounted: QueryClient[] = [];

async function settle(queryClient: QueryClient) {
  await vi.waitFor(() => expect(queryClient.isFetching()).toBe(0));
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  focusManager.setFocused(true);
  onlineManager.setOnline(true);
});

afterEach(() => {
  for (const queryClient of mounted.splice(0)) queryClient.unmount();
  vi.useRealTimers();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
});

describe("current permissions freshness", () => {
  it("declares an explicit freshness policy", () => {
    const options = currentPermissionsQueryOptions(
      authenticationClient(vi.fn()),
    );

    expect(CURRENT_PERMISSIONS_STALE_TIME_MS).toBe(30_000);
    expect(CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS).toBe(60_000);
    expect(options).toMatchObject({
      queryKey: authenticationKeys.currentPermissions(),
      refetchInterval: 60_000,
      refetchIntervalInBackground: false,
      refetchOnReconnect: true,
      refetchOnWindowFocus: true,
      staleTime: 30_000,
    });
  });

  it("fetches once for every consumer and serves fresh data from cache", async () => {
    const getCurrentPermissions = vi.fn().mockResolvedValue(administrator);
    const client = authenticationClient(getCurrentPermissions);
    const queryClient = mountedQueryClient();

    const consumers = [
      observe(queryClient, client),
      observe(queryClient, client),
      observe(queryClient, client),
    ];
    await settle(queryClient);

    expect(getCurrentPermissions).toHaveBeenCalledOnce();
    for (const { observer } of consumers) {
      expect(observer.getCurrentResult().data).toEqual(administrator);
    }

    // A new consumer (a feature mounting) within the stale time reuses it.
    observe(queryClient, client);
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await settle(queryClient);
    expect(getCurrentPermissions).toHaveBeenCalledOnce();
  });

  it("revalidates a stale snapshot when the window regains focus", async () => {
    const getCurrentPermissions = vi
      .fn()
      .mockResolvedValueOnce(administrator)
      .mockResolvedValueOnce(supportAgent);
    const queryClient = mountedQueryClient();
    const { observer } = observe(
      queryClient,
      authenticationClient(getCurrentPermissions),
    );
    await settle(queryClient);

    vi.advanceTimersByTime(CURRENT_PERMISSIONS_STALE_TIME_MS + 1);
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data).toEqual(supportAgent),
    );
    expect(getCurrentPermissions).toHaveBeenCalledTimes(2);
  });

  it("revalidates a stale snapshot when the network reconnects", async () => {
    const getCurrentPermissions = vi.fn().mockResolvedValue(administrator);
    const queryClient = mountedQueryClient();
    observe(queryClient, authenticationClient(getCurrentPermissions));
    await settle(queryClient);

    vi.advanceTimersByTime(CURRENT_PERMISSIONS_STALE_TIME_MS + 1);
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);

    await vi.waitFor(() =>
      expect(getCurrentPermissions).toHaveBeenCalledTimes(2),
    );
    await settle(queryClient);
  });

  it("refetches immediately when invalidated (session refresh)", async () => {
    const getCurrentPermissions = vi
      .fn()
      .mockResolvedValueOnce(administrator)
      .mockResolvedValueOnce(supportAgent);
    const queryClient = mountedQueryClient();
    const { observer } = observe(
      queryClient,
      authenticationClient(getCurrentPermissions),
    );
    await settle(queryClient);

    await invalidateCurrentPermissions(queryClient);

    expect(getCurrentPermissions).toHaveBeenCalledTimes(2);
    expect(observer.getCurrentResult().data).toEqual(supportAgent);
  });

  it.each([
    ["assigning", assignAdminUserRoleMutationOptions, "assignRole"],
    ["removing", removeAdminUserRoleMutationOptions, "removeRole"],
  ] as const)(
    "revalidates the caller's permissions after %s a role",
    async (_action, mutationOptions, method) => {
      const getCurrentPermissions = vi
        .fn()
        .mockResolvedValueOnce(administrator)
        .mockResolvedValueOnce(supportAgent);
      const queryClient = mountedQueryClient();
      const { observer } = observe(
        queryClient,
        authenticationClient(getCurrentPermissions),
      );
      await settle(queryClient);
      const adminUsers = { [method]: vi.fn().mockResolvedValue(undefined) };

      await queryClient
        .getMutationCache()
        .build(queryClient, mutationOptions(adminUsers as never, queryClient))
        .execute({
          reason: "Rotation",
          roleName: "Administrator",
          userId: "u",
        });

      expect(getCurrentPermissions).toHaveBeenCalledTimes(2);
      expect(observer.getCurrentResult().data).toEqual(supportAgent);
    },
  );

  it("keeps the current snapshot when a background revalidation fails", async () => {
    const getCurrentPermissions = vi
      .fn()
      .mockResolvedValueOnce(administrator)
      .mockRejectedValue(
        new ApiError({
          kind: "server",
          safeMessage: "Unavailable",
          status: 503,
        }),
      );
    const queryClient = mountedQueryClient();
    const { observer } = observe(
      queryClient,
      authenticationClient(getCurrentPermissions),
    );
    await settle(queryClient);

    void invalidateCurrentPermissions(queryClient);
    await vi.waitFor(
      () => expect(observer.getCurrentResult().isError).toBe(true),
      { timeout: 10_000 },
    );

    const result = observer.getCurrentResult();
    expect(result.data).toEqual(administrator);
    expect(result.isRefetchError).toBe(true);
    // Two retries for a 5xx, per the shared retry policy; no more.
    expect(getCurrentPermissions).toHaveBeenCalledTimes(4);
  });

  it("does not retry a permission or session answer", async () => {
    const getCurrentPermissions = vi.fn().mockRejectedValue(
      new ApiError({
        code: "session_inactive",
        kind: "forbidden",
        safeMessage: "Session inactive",
        status: 403,
      }),
    );
    const queryClient = mountedQueryClient();
    const { observer } = observe(
      queryClient,
      authenticationClient(getCurrentPermissions),
    );

    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isError).toBe(true),
    );
    expect(getCurrentPermissions).toHaveBeenCalledOnce();
  });
});

describe("current permissions polling", () => {
  // TanStack never polls on a server; these tests run in Node, so they
  // declare the browser runtime the portal shell actually polls in.
  beforeEach(() => {
    environmentManager.setIsServer(() => false);
  });
  afterEach(() => {
    environmentManager.setIsServer(() => typeof window === "undefined");
  });

  const unavailable = () =>
    new ApiError({ kind: "server", safeMessage: "Unavailable", status: 503 });

  it("revalidates about every minute while the tab is visible, following grants and removals", async () => {
    const getCurrentPermissions = vi
      .fn()
      .mockResolvedValueOnce(supportAgent)
      .mockResolvedValueOnce(administrator)
      .mockResolvedValueOnce(supportAgent);
    const queryClient = mountedQueryClient();
    const { observer } = observe(
      queryClient,
      authenticationClient(getCurrentPermissions),
    );
    await settle(queryClient);
    expect(observer.getCurrentResult().data).toEqual(supportAgent);

    // The stale time alone schedules nothing.
    await vi.advanceTimersByTimeAsync(CURRENT_PERMISSIONS_STALE_TIME_MS + 1);
    expect(getCurrentPermissions).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(
      CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS -
        CURRENT_PERMISSIONS_STALE_TIME_MS,
    );
    await settle(queryClient);
    expect(getCurrentPermissions).toHaveBeenCalledTimes(2);
    expect(observer.getCurrentResult().data).toEqual(administrator);

    await vi.advanceTimersByTimeAsync(CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS);
    await settle(queryClient);
    expect(getCurrentPermissions).toHaveBeenCalledTimes(3);
    expect(observer.getCurrentResult().data).toEqual(supportAgent);
  });

  it("does not poll while the tab is in the background, and revalidates on return", async () => {
    const getCurrentPermissions = vi.fn().mockResolvedValue(administrator);
    const queryClient = mountedQueryClient();
    observe(queryClient, authenticationClient(getCurrentPermissions));
    await settle(queryClient);

    focusManager.setFocused(false);
    await vi.advanceTimersByTimeAsync(
      5 * CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS,
    );
    expect(getCurrentPermissions).toHaveBeenCalledOnce();

    focusManager.setFocused(true);
    await vi.waitFor(() =>
      expect(getCurrentPermissions).toHaveBeenCalledTimes(2),
    );
    await settle(queryClient);
  });

  it("keeps the last snapshot when a poll fails", async () => {
    const getCurrentPermissions = vi
      .fn()
      .mockResolvedValueOnce(administrator)
      .mockRejectedValue(unavailable());
    const queryClient = mountedQueryClient();
    const { observer } = observe(
      queryClient,
      authenticationClient(getCurrentPermissions),
    );
    await settle(queryClient);

    await vi.advanceTimersByTimeAsync(CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS);
    // The shared retry policy: two retries for a 5xx (1 s, then 2 s).
    await vi.advanceTimersByTimeAsync(3_000);
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().isRefetchError).toBe(true),
    );

    expect(observer.getCurrentResult().data).toEqual(administrator);
    expect(getCurrentPermissions).toHaveBeenCalledTimes(4);
  });

  it("shares one request between consumers on a poll", async () => {
    let answerPoll: (value: typeof administrator) => void = () => undefined;
    const getCurrentPermissions = vi
      .fn()
      .mockResolvedValueOnce(administrator)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            answerPoll = resolve;
          }),
      );
    const client = authenticationClient(getCurrentPermissions);
    const queryClient = mountedQueryClient();
    const consumers = [
      observe(queryClient, client),
      observe(queryClient, client),
    ];
    await settle(queryClient);

    await vi.advanceTimersByTimeAsync(CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS);
    answerPoll(supportAgent);
    await settle(queryClient);

    expect(getCurrentPermissions).toHaveBeenCalledTimes(2);
    for (const { observer } of consumers) {
      expect(observer.getCurrentResult().data).toEqual(supportAgent);
    }
  });

  it("stops polling once the observer is disabled (session terminating)", async () => {
    const getCurrentPermissions = vi.fn().mockResolvedValue(administrator);
    const client = authenticationClient(getCurrentPermissions);
    const queryClient = mountedQueryClient();
    const { observer } = observe(queryClient, client);
    await settle(queryClient);

    observer.setOptions({
      ...currentPermissionsQueryOptions(client),
      enabled: false,
    });
    await queryClient.cancelQueries();
    queryClient.clear();
    await vi.advanceTimersByTimeAsync(
      5 * CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS,
    );
    focusManager.setFocused(false);
    focusManager.setFocused(true);

    expect(getCurrentPermissions).toHaveBeenCalledOnce();
    // Cleared data does not come back.
    expect(
      queryClient.getQueryData(authenticationKeys.currentPermissions()),
    ).toBeUndefined();
  });
});

describe("current permissions isolation between sessions", () => {
  it("logout clears the permissions and every other private query", async () => {
    const queryClient = mountedQueryClient();
    queryClient.setQueryData(
      authenticationKeys.currentPermissions(),
      administrator,
    );
    queryClient.setQueryData(["admin-users", "list"], [{ id: "u" }]);
    const logout = vi.fn().mockRejectedValue(new Error("offline"));

    await queryClient
      .getMutationCache()
      .build(
        queryClient,
        logoutMutationOptions(
          { logout } as unknown as AuthenticationClient,
          queryClient,
        ),
      )
      .execute(undefined)
      .catch(() => undefined);

    expect(
      queryClient.getQueryData(authenticationKeys.currentPermissions()),
    ).toBeUndefined();
    expect(queryClient.getQueryData(["admin-users", "list"])).toBeUndefined();
  });

  it("a cleared client never serves the previous account's permissions", async () => {
    const queryClient = mountedQueryClient();
    const first = observe(
      queryClient,
      authenticationClient(vi.fn().mockResolvedValue(administrator)),
    );
    await settle(queryClient);
    first.unsubscribe();

    // Account change: the portal clears the client before entering again.
    queryClient.clear();
    const getNextPermissions = vi.fn().mockResolvedValue(supportAgent);
    const next = observe(queryClient, authenticationClient(getNextPermissions));

    expect(next.observer.getCurrentResult().data).toBeUndefined();
    await settle(queryClient);
    expect(next.observer.getCurrentResult().data).toEqual(supportAgent);
    expect(getNextPermissions).toHaveBeenCalledOnce();
  });
});

import type { AuthenticationClient } from "@template/api-client/authentication";
import { authenticationOperations } from "@template/api-client/authentication";
import type { QueryClient } from "@tanstack/react-query";
import { getInfiniteQueryOptions } from "../query-client/get-infinite-query-options";
import { getQueryOptions } from "../query-client/get-query-options";
import { authenticationKeys } from "./authentication.keys";

export const twoFactorStatusQueryOptions = (client: AuthenticationClient) =>
  getQueryOptions(authenticationOperations.getTwoFactorStatus, {
    queryKey: authenticationKeys.twoFactorStatus(),
    queryFn: ({ signal }) => client.getTwoFactorStatus({ signal }),
  });

/**
 * Revalidation of the caller's effective permissions, which can change
 * during a session (a role granted or removed). Three separate mechanisms:
 *
 * - Stale time (30 s, the client default, stated on purpose): how long a
 *   snapshot counts as fresh. It schedules nothing by itself; it only lets
 *   focus/reconnect events and new observers skip a fresh snapshot.
 * - Polling (about every 60 s): revalidates while the tab is visible and
 *   the query is observed (the shell stays mounted across client routes, so
 *   nothing else would). TanStack skips ticks while the document is hidden
 *   (`refetchIntervalInBackground: false`) and never runs two fetches of one
 *   query at once; the observer disables it when the session terminates.
 * - Events: a stale snapshot revalidates when the window regains focus and
 *   when the network reconnects; browser session refreshes and role
 *   mutations invalidate it (`invalidateCurrentPermissions`).
 *
 * A visible, online tab therefore normally sees a role change within about
 * a minute; a hidden tab, a network failure or browser timer throttling can
 * delay that. This is navigation freshness, not a revocation guarantee: the
 * backend authorizes every request regardless of this snapshot.
 */
export const CURRENT_PERMISSIONS_STALE_TIME_MS = 30_000;
export const CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS = 60_000;

export const currentPermissionsQueryOptions = (client: AuthenticationClient) =>
  getQueryOptions(authenticationOperations.getCurrentPermissions, {
    queryKey: authenticationKeys.currentPermissions(),
    queryFn: ({ signal }) => client.getCurrentPermissions({ signal }),
    staleTime: CURRENT_PERMISSIONS_STALE_TIME_MS,
    refetchInterval: CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

/**
 * Marks the caller's permissions stale and refetches them if observed:
 * after a session refresh or a role change that may affect the caller.
 */
export const invalidateCurrentPermissions = (queryClient?: QueryClient) =>
  queryClient?.invalidateQueries({
    queryKey: authenticationKeys.currentPermissions(),
  });

export const activeSessionsQueryOptions = (client: AuthenticationClient) =>
  getQueryOptions(authenticationOperations.listActiveSessions, {
    queryKey: authenticationKeys.sessions(),
    queryFn: ({ signal }) => client.listActiveSessions({ signal }),
  });

export const securityActivityQueryOptions = (
  client: AuthenticationClient,
  limit?: number,
) =>
  getInfiniteQueryOptions(authenticationOperations.getSecurityActivity, {
    queryKey: authenticationKeys.securityActivityList({ Limit: limit }),
    queryFn: ({ pageParam, signal }) =>
      client.getSecurityActivity(
        { Cursor: pageParam, Limit: limit },
        { signal },
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

export const passkeysQueryOptions = (client: AuthenticationClient) =>
  getQueryOptions(authenticationOperations.listPasskeys, {
    queryKey: authenticationKeys.passkeys(),
    queryFn: ({ signal }) => client.listPasskeys({ signal }),
  });

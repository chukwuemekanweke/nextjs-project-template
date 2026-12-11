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
 * Freshness of the caller's effective permissions, which can change during
 * a session (a role granted or removed). The 30-second stale time matches
 * the client default (`queryClientDefaults.staleTime`) and is stated here
 * on purpose: it bounds how long navigation can lag a role change while
 * the one shell-level observer keeps reads deduplicated. Unlike the client
 * default, a stale snapshot revalidates when the window regains focus, and
 * (as by default) when the network reconnects. There is no polling and no
 * refetch on navigation: the shell stays mounted across client routes.
 * Browser session refreshes and role mutations invalidate it explicitly
 * (`invalidateCurrentPermissions`). The backend authorizes every request
 * regardless of how fresh this snapshot is.
 */
export const CURRENT_PERMISSIONS_STALE_TIME_MS = 30_000;

export const currentPermissionsQueryOptions = (client: AuthenticationClient) =>
  getQueryOptions(authenticationOperations.getCurrentPermissions, {
    queryKey: authenticationKeys.currentPermissions(),
    queryFn: ({ signal }) => client.getCurrentPermissions({ signal }),
    staleTime: CURRENT_PERMISSIONS_STALE_TIME_MS,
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

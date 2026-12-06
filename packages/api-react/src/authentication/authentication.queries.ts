import type { AuthenticationClient } from "@template/api-client/authentication";
import { authenticationOperations } from "@template/api-client/authentication";
import { getInfiniteQueryOptions } from "../query-client/get-infinite-query-options";
import { getQueryOptions } from "../query-client/get-query-options";
import { authenticationKeys } from "./authentication.keys";

export const twoFactorStatusQueryOptions = (client: AuthenticationClient) =>
  getQueryOptions(authenticationOperations.getTwoFactorStatus, {
    queryKey: authenticationKeys.twoFactorStatus(),
    queryFn: ({ signal }) => client.getTwoFactorStatus({ signal }),
  });

export const currentPermissionsQueryOptions = (client: AuthenticationClient) =>
  getQueryOptions(authenticationOperations.getCurrentPermissions, {
    queryKey: authenticationKeys.currentPermissions(),
    queryFn: ({ signal }) => client.getCurrentPermissions({ signal }),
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

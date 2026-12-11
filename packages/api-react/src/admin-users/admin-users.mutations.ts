import type { AdminUsersClient } from "@template/api-client/admin-users";
import { mutationOptions, type QueryClient } from "@tanstack/react-query";
import { invalidateCurrentPermissions } from "../authentication/authentication.queries";
import { adminUserKeys } from "./admin-users.keys";

type UserMutation = Readonly<{
  userId: string;
  reason: string;
}>;
type RoleMutation = UserMutation & Readonly<{ roleName: string }>;
type SessionMutation = UserMutation & Readonly<{ sessionId: string }>;

const invalidateUser = (queryClient: QueryClient | undefined, userId: string) =>
  Promise.all([
    queryClient?.invalidateQueries({ queryKey: adminUserKeys.lists() }),
    queryClient?.invalidateQueries({ queryKey: adminUserKeys.detail(userId) }),
  ]);

export const lockAdminUserMutationOptions = (
  client: AdminUsersClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...adminUserKeys.all, "lock"],
    mutationFn: ({ userId, reason }: UserMutation) =>
      client.lock({ userId }, { reason }),
    onSuccess: (_data, { userId }) => invalidateUser(queryClient, userId),
    retry: false,
  });

export const unlockAdminUserMutationOptions = (
  client: AdminUsersClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...adminUserKeys.all, "unlock"],
    mutationFn: ({ userId, reason }: UserMutation) =>
      client.unlock({ userId }, { reason }),
    onSuccess: (_data, { userId }) => invalidateUser(queryClient, userId),
    retry: false,
  });

export const assignAdminUserRoleMutationOptions = (
  client: AdminUsersClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...adminUserKeys.all, "assign-role"],
    mutationFn: ({ userId, roleName, reason }: RoleMutation) =>
      client.assignRole({ userId, roleName }, { reason }),
    onSuccess: async (_data, { userId }) => {
      await invalidateUser(queryClient, userId);
      await queryClient?.invalidateQueries({
        queryKey: adminUserKeys.roles(userId),
      });
      // The target may be the signed-in administrator; the browser does not
      // know its own user id, so the caller's permissions are revalidated.
      await invalidateCurrentPermissions(queryClient);
    },
    retry: false,
  });

export const removeAdminUserRoleMutationOptions = (
  client: AdminUsersClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...adminUserKeys.all, "remove-role"],
    mutationFn: ({ userId, roleName, reason }: RoleMutation) =>
      client.removeRole({ userId, roleName }, { reason }),
    onSuccess: async (_data, { userId }) => {
      await invalidateUser(queryClient, userId);
      await queryClient?.invalidateQueries({
        queryKey: adminUserKeys.roles(userId),
      });
      // The target may be the signed-in administrator; the browser does not
      // know its own user id, so the caller's permissions are revalidated.
      await invalidateCurrentPermissions(queryClient);
    },
    retry: false,
  });

export const revokeAdminUserSessionMutationOptions = (
  client: AdminUsersClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...adminUserKeys.all, "revoke-session"],
    mutationFn: ({ userId, sessionId, reason }: SessionMutation) =>
      client.revokeSession({ userId, sessionId }, { reason }),
    onSuccess: (_data, { userId }) =>
      queryClient?.invalidateQueries({
        queryKey: adminUserKeys.sessions(userId),
      }),
    retry: false,
  });

export const revokeAllAdminUserSessionsMutationOptions = (
  client: AdminUsersClient,
  queryClient?: QueryClient,
) =>
  mutationOptions({
    mutationKey: [...adminUserKeys.all, "revoke-all-sessions"],
    mutationFn: ({ userId, reason }: UserMutation) =>
      client.revokeAllSessions({ userId }, { reason }),
    onSuccess: (_data, { userId }) =>
      queryClient?.invalidateQueries({
        queryKey: adminUserKeys.sessions(userId),
      }),
    retry: false,
  });

import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  AdminSecurityMutationRequest,
  AdminUserPathParams,
  AdminUserRolePathParams,
  AdminUserSessionPathParams,
  ListAdminUsersQuery,
  VerifyAdminStepUpRequest,
} from "./contracts";
import * as operations from "./operations";

export function createAdminUsersClient(transport: ApiTransport) {
  return {
    list: (query?: ListAdminUsersQuery, options?: ApiOperationOptions) =>
      operations.listAdminUsers(transport, query, options),
    get: (params: AdminUserPathParams, options?: ApiOperationOptions) =>
      operations.getAdminUser(transport, params, options),
    getRoles: (params: AdminUserPathParams, options?: ApiOperationOptions) =>
      operations.getAdminUserRoles(transport, params, options),
    lock: (
      params: AdminUserPathParams,
      body: AdminSecurityMutationRequest,
      options?: ApiOperationOptions,
    ) => operations.lockAdminUser(transport, params, body, options),
    unlock: (
      params: AdminUserPathParams,
      body: AdminSecurityMutationRequest,
      options?: ApiOperationOptions,
    ) => operations.unlockAdminUser(transport, params, body, options),
    assignRole: (
      params: AdminUserRolePathParams,
      body: AdminSecurityMutationRequest,
      options?: ApiOperationOptions,
    ) => operations.assignAdminUserRole(transport, params, body, options),
    removeRole: (
      params: AdminUserRolePathParams,
      body: AdminSecurityMutationRequest,
      options?: ApiOperationOptions,
    ) => operations.removeAdminUserRole(transport, params, body, options),
    revokeSession: (
      params: AdminUserSessionPathParams,
      body: AdminSecurityMutationRequest,
      options?: ApiOperationOptions,
    ) => operations.revokeAdminUserSession(transport, params, body, options),
    revokeAllSessions: (
      params: AdminUserPathParams,
      body: AdminSecurityMutationRequest,
      options?: ApiOperationOptions,
    ) =>
      operations.revokeAllAdminUserSessions(transport, params, body, options),
    verifyStepUp: (
      body: VerifyAdminStepUpRequest,
      options?: ApiOperationOptions,
    ) => operations.verifyAdminStepUp(transport, body, options),
  };
}

export type AdminUsersClient = ReturnType<typeof createAdminUsersClient>;

import type { ApiOperationOptions, ApiTransport } from "../client";
import {
  adminUsersOperations,
  type AdminSecurityMutationRequest,
  type AdminUserDetail,
  type AdminUserListPage,
  type AdminUserMutationResponse,
  type AdminUserPathParams,
  type AdminUserRolePathParams,
  type AdminUserRolesResponse,
  type AdminUserSessionPathParams,
  type ListAdminUsersQuery,
  type VerifyAdminStepUpRequest,
  type VerifyAdminStepUpResponse,
} from "./contracts";

export const listAdminUsers = (
  client: ApiTransport,
  query: ListAdminUsersQuery = {},
  options?: ApiOperationOptions,
) =>
  client.request<AdminUserListPage>({
    ...adminUsersOperations.list,
    ...options,
    query: {
      IsLocked: query.isLocked,
      Page: query.page,
      PageSize: query.pageSize,
      Role: query.role,
      Search: query.search,
      TenantId: query.tenantId,
    },
  });

export const getAdminUser = (
  client: ApiTransport,
  pathParams: AdminUserPathParams,
  options?: ApiOperationOptions,
) =>
  client.request<AdminUserDetail>({
    ...adminUsersOperations.get,
    ...options,
    pathParams,
  });

export const getAdminUserRoles = (
  client: ApiTransport,
  pathParams: AdminUserPathParams,
  options?: ApiOperationOptions,
) =>
  client.request<AdminUserRolesResponse>({
    ...adminUsersOperations.getRoles,
    ...options,
    pathParams,
  });

function mutateUser(
  client: ApiTransport,
  operation:
    | typeof adminUsersOperations.lock
    | typeof adminUsersOperations.unlock
    | typeof adminUsersOperations.revokeAllSessions,
  pathParams: AdminUserPathParams,
  request: AdminSecurityMutationRequest,
  options?: ApiOperationOptions,
) {
  return client.request<AdminUserMutationResponse>({
    ...operation,
    ...options,
    body: request,
    pathParams,
  });
}

export const lockAdminUser = (
  client: ApiTransport,
  pathParams: AdminUserPathParams,
  request: AdminSecurityMutationRequest,
  options?: ApiOperationOptions,
) =>
  mutateUser(client, adminUsersOperations.lock, pathParams, request, options);

export const unlockAdminUser = (
  client: ApiTransport,
  pathParams: AdminUserPathParams,
  request: AdminSecurityMutationRequest,
  options?: ApiOperationOptions,
) =>
  mutateUser(client, adminUsersOperations.unlock, pathParams, request, options);

function mutateRole(
  client: ApiTransport,
  operation:
    | typeof adminUsersOperations.assignRole
    | typeof adminUsersOperations.removeRole,
  pathParams: AdminUserRolePathParams,
  request: AdminSecurityMutationRequest,
  options?: ApiOperationOptions,
) {
  return client.request<AdminUserMutationResponse>({
    ...operation,
    ...options,
    body: request,
    pathParams,
  });
}

export const assignAdminUserRole = (
  client: ApiTransport,
  pathParams: AdminUserRolePathParams,
  request: AdminSecurityMutationRequest,
  options?: ApiOperationOptions,
) =>
  mutateRole(
    client,
    adminUsersOperations.assignRole,
    pathParams,
    request,
    options,
  );

export const removeAdminUserRole = (
  client: ApiTransport,
  pathParams: AdminUserRolePathParams,
  request: AdminSecurityMutationRequest,
  options?: ApiOperationOptions,
) =>
  mutateRole(
    client,
    adminUsersOperations.removeRole,
    pathParams,
    request,
    options,
  );

export const revokeAdminUserSession = (
  client: ApiTransport,
  pathParams: AdminUserSessionPathParams,
  request: AdminSecurityMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<AdminUserMutationResponse>({
    ...adminUsersOperations.revokeSession,
    ...options,
    body: request,
    pathParams,
  });

export const revokeAllAdminUserSessions = (
  client: ApiTransport,
  pathParams: AdminUserPathParams,
  request: AdminSecurityMutationRequest,
  options?: ApiOperationOptions,
) =>
  mutateUser(
    client,
    adminUsersOperations.revokeAllSessions,
    pathParams,
    request,
    options,
  );

export const verifyAdminStepUp = (
  client: ApiTransport,
  request: VerifyAdminStepUpRequest,
  options?: ApiOperationOptions,
) =>
  client.request<VerifyAdminStepUpResponse>({
    ...adminUsersOperations.verifyStepUp,
    ...options,
    body: request,
  });

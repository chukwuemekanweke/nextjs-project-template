export type AdminUserPathParams = { userId: string };
export type AdminUserRolePathParams = AdminUserPathParams & {
  roleName: string;
};
export type AdminUserSessionPathParams = AdminUserPathParams & {
  sessionId: string;
};

export type AdminStakeholderSummary = {
  stakeholderId: string;
  tenantId: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  isVerified: boolean;
};

export type AdminKycSummary = {
  verificationId: string;
  status: string;
  startedAtUtc: string;
  completedAtUtc: string | null;
};

export type AdminSubscriptionSummary = {
  subscriptionId: string;
  planCode: string;
  status: string;
  entitlementEndUtc: string | null;
};

export type AdminLoginSummary = {
  occurredAtUtc: string;
  deviceName: string | null;
  devicePlatform: string | null;
  browserName: string | null;
};

export type AdminUserListItem = {
  userId: string;
  email: string;
  emailConfirmed: boolean;
  isAdministrativelyLocked: boolean;
  temporaryLockoutEndUtc: string | null;
  createdAtUtc: string;
  stakeholder: AdminStakeholderSummary | null;
  roles: string[];
  kyc: AdminKycSummary | null;
};

export type AdminUserListPage = {
  items: AdminUserListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
};

export type ListAdminUsersQuery = {
  search?: string;
  role?: string;
  isLocked?: boolean;
  tenantId?: string;
  page?: number;
  pageSize?: number;
};

export type AdminUserDetail = {
  userId: string;
  email: string;
  emailConfirmed: boolean;
  isAdministrativelyLocked: boolean;
  administrativelyLockedAtUtc: string | null;
  temporaryLockoutEndUtc: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
  roles: string[];
  stakeholder: AdminStakeholderSummary | null;
  activeSessionCount: number;
  latestLogin: AdminLoginSummary | null;
  kyc: AdminKycSummary | null;
  subscription: AdminSubscriptionSummary | null;
};

export type AdminUserRolesResponse = {
  userId: string;
  roles: string[];
};

export type AdminSecurityMutationRequest = { reason: string };
export type AdminUserMutationResponse = {
  userId: string;
  action: string;
  changed: boolean;
  roles?: string[] | null;
};

export type StepUpIntendedRequest = {
  method: string;
  path: string;
  query: Readonly<Record<string, readonly string[]>> | null;
  body: unknown | null;
};

export type VerifyAdminStepUpRequest = {
  verificationMethod: "authenticator";
  code: string;
  operation: string;
  intendedRequest: StepUpIntendedRequest;
};

export type VerifyAdminStepUpResponse = {
  authorizationToken: string;
  expiresAtUtc: string;
};

export const adminUsersOperations = {
  list: { method: "GET", path: "/api/v1/admin/users" },
  get: { method: "GET", path: "/api/v1/admin/users/{userId}" },
  getRoles: { method: "GET", path: "/api/v1/admin/users/{userId}/roles" },
  lock: { method: "POST", path: "/api/v1/admin/users/{userId}/lock" },
  unlock: { method: "POST", path: "/api/v1/admin/users/{userId}/unlock" },
  assignRole: {
    method: "PUT",
    path: "/api/v1/admin/users/{userId}/roles/{roleName}",
  },
  removeRole: {
    method: "DELETE",
    path: "/api/v1/admin/users/{userId}/roles/{roleName}",
  },
  revokeSession: {
    method: "DELETE",
    path: "/api/v1/admin/users/{userId}/sessions/{sessionId}",
  },
  revokeAllSessions: {
    method: "DELETE",
    path: "/api/v1/admin/users/{userId}/sessions",
  },
  verifyStepUp: {
    method: "POST",
    path: "/api/v1/authentication/security/step-up/verifications",
  },
} as const;

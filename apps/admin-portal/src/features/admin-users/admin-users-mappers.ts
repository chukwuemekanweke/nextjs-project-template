import type {
  AdminUserDetail as AdminUserDetailDto,
  AdminUserListItem as AdminUserListItemDto,
} from "@template/api-client/admin-users";
import { parseAdminKycStatus } from "@/features/admin-kyc/kyc-model";
import type {
  AdminRoleRef,
  AdminUserDetailRecord,
  AdminUserListItem,
} from "./users-model";

const UNAVAILABLE_ROLES =
  "The backend does not publish an assignable-role catalogue.";
const UNAVAILABLE_SESSIONS =
  "The backend reports only the active-session count; session details are unavailable.";
const UNAVAILABLE_ACTIVITY =
  "Security activity is not included in the admin-user API.";

function role(name: string): AdminRoleRef {
  return { id: name, name };
}

function displayName(user: {
  email: string;
  stakeholder: { firstName: string; lastName: string } | null;
}) {
  const name = user.stakeholder
    ? `${user.stakeholder.firstName} ${user.stakeholder.lastName}`.trim()
    : "";
  return name || user.email;
}

export function mapAdminUserListItem(
  user: AdminUserListItemDto,
): AdminUserListItem {
  return {
    accountStatus: user.isAdministrativelyLocked ? "locked" : "active",
    displayName: displayName(user),
    email: user.email,
    id: user.userId,
    kycStatus: user.kyc ? parseAdminKycStatus(user.kyc.status) : undefined,
    roles: user.roles.map(role),
  };
}

export function mapAdminUserDetail(
  user: AdminUserDetailDto,
  assignedRoles = user.roles,
): AdminUserDetailRecord {
  return {
    activity: { reason: UNAVAILABLE_ACTIVITY, state: "unavailable" },
    assignableRoles: { reason: UNAVAILABLE_ROLES, state: "unavailable" },
    kyc: {
      data: user.kyc
        ? {
            startedAt: user.kyc.startedAtUtc,
            status: parseAdminKycStatus(user.kyc.status),
            verificationId: user.kyc.verificationId,
          }
        : null,
      state: "ready",
    },
    sessions: {
      reason: `${UNAVAILABLE_SESSIONS} Active sessions: ${user.activeSessionCount}.`,
      state: "unavailable",
    },
    subscription: {
      data: user.subscription
        ? {
            planName: user.subscription.planCode,
            renewsAt: user.subscription.entitlementEndUtc ?? undefined,
            status: user.subscription.status,
          }
        : null,
      state: "ready",
    },
    user: {
      account: {
        createdAt: user.createdAtUtc,
        fullName: displayName(user),
        lastLoginAt: user.latestLogin?.occurredAtUtc ?? null,
      },
      accountStatus: user.isAdministrativelyLocked ? "locked" : "active",
      displayName: displayName(user),
      email: user.email,
      emailConfirmed: user.emailConfirmed,
      id: user.userId,
      roles: assignedRoles.map(role),
      tenantName: user.stakeholder?.tenantId,
    },
  };
}

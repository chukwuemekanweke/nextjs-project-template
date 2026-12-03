import type { AdminDetailState } from "@/components/admin-patterns";
import { demoTimestamp } from "../admin-demo-shared/demo-calendar";
import { demoUsers } from "../admin-demo-shared/demo-seed";
import type {
  AdminPermissionGroup,
  AdminPermissionMatrix,
  AdminRoleEditRecord,
  AdminRoleKind,
  AdminRolesModel,
} from "./roles-model";

/*
 * SAMPLE DATA for the published roles demo (`/roles`, `/roles/[roleId]`,
 * `/roles/new`). There is no role or permission API (DR-073): this
 * catalogue is a visual sample, never evaluated, and says nothing about the
 * signed-in administrator's real access (the proxy checks one configured
 * role claim). Members are the shared fictional demo users.
 */

/** Sample permission catalogue (16 keys, reference layout). */
export const demoPermissionGroups: readonly AdminPermissionGroup[] = [
  {
    id: "users",
    label: "Users",
    permissions: [
      {
        description:
          "Profiles, account status, sessions and security activity.",
        key: "users.read",
        label: "View users",
      },
      {
        description:
          "Lock or unlock accounts, revoke sessions and assign roles.",
        key: "users.manage",
        label: "Manage users",
      },
      {
        description: "Registration and active-user reports.",
        key: "users.analytics.read",
        label: "User analytics",
      },
    ],
  },
  {
    id: "kyc",
    label: "KYC",
    permissions: [
      {
        description: "KYC queue, status history and provider references.",
        key: "kyc.read",
        label: "View verifications",
      },
      {
        description: "Refresh a verification when allowed.",
        key: "kyc.manage",
        label: "Manage verifications",
      },
    ],
  },
  {
    id: "payments",
    label: "Payments",
    permissions: [
      { key: "payments.read", label: "View payments" },
      { key: "payments.manage", label: "Manage payment providers" },
      { key: "payments.analytics.read", label: "Payment analytics" },
    ],
  },
  {
    id: "subscriptions",
    label: "Subscriptions",
    permissions: [
      { key: "subscriptions.read", label: "View subscriptions" },
      { key: "subscriptions.manage", label: "Manage subscriptions" },
      { key: "subscriptions.allocate", label: "Allocate subscriptions" },
      { key: "subscriptions.plans.manage", label: "Manage plans" },
      { key: "subscriptions.analytics.read", label: "Subscription analytics" },
    ],
  },
  {
    id: "platform",
    label: "Platform",
    permissions: [
      { key: "providers.manage", label: "Manage service providers" },
      { key: "roles.read", label: "View roles" },
      { key: "roles.manage", label: "Manage roles" },
    ],
  },
];

const allKeys = demoPermissionGroups.flatMap((group) =>
  group.permissions.map((permission) => permission.key),
);

type DemoRole = Readonly<{
  id: string;
  name: string;
  description: string;
  kind: AdminRoleKind;
  permissions: readonly string[];
  /** Indexes into the shared demo users. */
  members: readonly number[];
  updatedDaysAgo: number;
}>;

const demoRoles: readonly DemoRole[] = [
  {
    description: "Full access to every admin area.",
    id: "demo-role-administrator",
    kind: "system",
    members: [0, 5],
    name: "Administrator",
    permissions: allKeys,
    updatedDaysAgo: 120,
  },
  {
    description: "Reviews identity verification.",
    id: "demo-role-compliance",
    kind: "system",
    members: [2, 6, 9],
    name: "Compliance officer",
    permissions: ["users.read", "kyc.read", "kyc.manage"],
    updatedDaysAgo: 64,
  },
  {
    description: "Payments, plans and subscriptions.",
    id: "demo-role-finance",
    kind: "system",
    members: [3, 7],
    name: "Finance officer",
    permissions: [
      "payments.read",
      "payments.manage",
      "payments.analytics.read",
      "subscriptions.read",
      "subscriptions.manage",
      "subscriptions.allocate",
      "subscriptions.analytics.read",
    ],
    updatedDaysAgo: 41,
  },
  {
    description: "Answers customer questions.",
    id: "demo-role-support",
    kind: "system",
    members: [1, 4, 8, 10],
    name: "Support agent",
    permissions: ["users.read", "subscriptions.read"],
    updatedDaysAgo: 30,
  },
  {
    description: "Sample custom role for support team leads.",
    id: "demo-role-support-lead",
    kind: "custom",
    members: [11],
    name: "Support lead",
    permissions: [
      "users.read",
      "users.manage",
      "users.analytics.read",
      "kyc.read",
      "subscriptions.read",
    ],
    updatedDaysAgo: 6,
  },
];

export const demoPermissionMatrix: AdminPermissionMatrix = {
  grants: Object.fromEntries(
    demoRoles.map((role) => [role.id, role.permissions]),
  ),
  groups: demoPermissionGroups,
  roles: demoRoles.map(({ id, name }) => ({ id, name })),
};

export const rolesDemoModel: Extract<AdminRolesModel, { state: "ready" }> = {
  matrix: { data: demoPermissionMatrix, state: "ready" },
  roles: demoRoles.map((role) => ({
    description: role.description,
    id: role.id,
    kind: role.kind,
    memberCount: role.members.length,
    name: role.name,
    permissionCount: role.permissions.length,
  })),
  state: "ready",
  totalPermissions: allKeys.length,
};

/** The role editor record for a sample role id, or `notFound`. */
export function roleEditDemoState(
  roleId: string,
): AdminDetailState<AdminRoleEditRecord> {
  const role = demoRoles.find((candidate) => candidate.id === roleId);
  if (!role) return { state: "notFound" };
  return {
    record: {
      groups: { data: demoPermissionGroups, state: "ready" },
      members: {
        data: role.members.map((index) => {
          const user = demoUsers[index]!;
          return {
            displayName: user.displayName,
            email: user.email,
            id: user.id,
          };
        }),
        state: "ready",
      },
      role: {
        description: role.description,
        id: role.id,
        kind: role.kind,
        name: role.name,
        permissions: role.permissions,
        updatedAt: demoTimestamp(role.updatedDaysAgo, "10:15"),
        updatedBy: demoUsers[0]!.displayName,
      },
    },
    state: "ready",
  };
}

/** An empty custom role for the "New role" presentation. */
export const newRoleDemoState: AdminDetailState<AdminRoleEditRecord> = {
  record: {
    groups: { data: demoPermissionGroups, state: "ready" },
    members: { data: [], state: "ready" },
    role: {
      description: "",
      id: "demo-role-new",
      kind: "custom",
      name: "New role",
      permissions: [],
    },
  },
  state: "ready",
};

import { describe, expect, it } from "vitest";
import type {
  AdminUserDetail,
  AdminUserListItem,
} from "@template/api-client/admin-users";
import {
  mapAdminUserDetail,
  mapAdminUserListItem,
} from "./admin-users-mappers";

const stakeholder = {
  avatarUrl: null,
  firstName: "Ada",
  isVerified: true,
  lastName: "Lovelace",
  stakeholderId: "stakeholder-1",
  tenantId: "tenant-1",
};

describe("live admin-user mapping", () => {
  it("maps supported list fields without inventing plan or login data", () => {
    const source: AdminUserListItem = {
      createdAtUtc: "2026-12-01T08:00:00Z",
      email: "ada@example.test",
      emailConfirmed: true,
      isAdministrativelyLocked: false,
      kyc: {
        completedAtUtc: null,
        startedAtUtc: "2026-11-30T08:00:00Z",
        status: "FutureStatus",
        verificationId: "verification-1",
      },
      roles: ["Administrator"],
      stakeholder,
      temporaryLockoutEndUtc: null,
      userId: "user-1",
    };

    expect(mapAdminUserListItem(source)).toEqual({
      accountStatus: "active",
      displayName: "Ada Lovelace",
      email: "ada@example.test",
      id: "user-1",
      kycStatus: "unknown",
      roles: [{ id: "Administrator", name: "Administrator" }],
    });
  });

  it("keeps latest login distinct and marks unsupported sections unavailable", () => {
    const source: AdminUserDetail = {
      activeSessionCount: 3,
      administrativelyLockedAtUtc: null,
      createdAtUtc: "2026-11-01T08:00:00Z",
      email: "ada@example.test",
      emailConfirmed: true,
      isAdministrativelyLocked: false,
      kyc: null,
      latestLogin: {
        browserName: "Firefox",
        deviceName: null,
        devicePlatform: "Linux",
        occurredAtUtc: "2026-12-01T08:00:00Z",
      },
      roles: ["Administrator"],
      stakeholder,
      subscription: null,
      temporaryLockoutEndUtc: null,
      updatedAtUtc: "2026-12-01T08:00:00Z",
      userId: "user-1",
    };

    const record = mapAdminUserDetail(source);
    expect(record.user.account.lastLoginAt).toBe("2026-12-01T08:00:00Z");
    expect(record.user.account.lastActiveAt).toBeUndefined();
    expect(record.sessions).toMatchObject({ state: "unavailable" });
    expect(record.activity).toMatchObject({ state: "unavailable" });
    expect(record.assignableRoles).toMatchObject({ state: "unavailable" });
    expect(record.kyc).toEqual({ data: null, state: "ready" });
  });
});

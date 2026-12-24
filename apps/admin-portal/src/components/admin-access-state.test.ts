import { ApiError } from "@template/api-client";
import { describe, expect, it } from "vitest";
import { adminNavigation } from "@/config/navigation";
import {
  adminAccessNavigation,
  adminAccessState,
  type CurrentPermissionsRead,
} from "./admin-access-state";

const unavailable = new ApiError({
  correlationId: "0HN8:3",
  kind: "server",
  safeMessage: "Unavailable",
  status: 503,
});
const eligible = (permissions: string[], roles = ["SupportAgent"]) => ({
  isAdminPortalEligible: true,
  permissions,
  roles,
});
const hrefs = (read: CurrentPermissionsRead) =>
  adminAccessNavigation(adminAccessState(read)).flatMap((group) =>
    group.items.map((item) => item.href),
  );
const allHrefs = adminNavigation.flatMap((group) =>
  group.items.map((item) => item.href),
);
const unrestricted = adminNavigation.flatMap((group) =>
  group.items.filter((item) => !item.permission).map((item) => item.href),
);

describe("adminAccessState", () => {
  it("is loading until the first read settles", () => {
    expect(adminAccessState({ error: null, status: "pending" })).toEqual({
      status: "loading",
    });
  });

  it("is ready for an eligible administrator, with or without permissions", () => {
    for (const permissions of [["users.read"], []]) {
      expect(
        adminAccessState({
          data: eligible(permissions),
          error: null,
          status: "success",
        }),
      ).toEqual({ snapshot: eligible(permissions), status: "ready" });
    }
  });

  it("keeps the session's snapshot when a background read fails", () => {
    expect(
      adminAccessState({
        data: eligible(["users.read"]),
        error: unavailable,
        status: "error",
      }),
    ).toEqual({
      error: unavailable,
      snapshot: eligible(["users.read"]),
      status: "stale",
    });
  });

  it("never reads a failed first read as 'no permissions' or 'ineligible'", () => {
    expect(adminAccessState({ error: unavailable, status: "error" })).toEqual({
      error: unavailable,
      status: "unavailable",
    });
  });

  it("is revoked only on a successful ineligible answer", () => {
    const ineligible = {
      isAdminPortalEligible: false,
      permissions: [],
      roles: [],
    };
    expect(
      adminAccessState({ data: ineligible, error: null, status: "success" }),
    ).toEqual({ status: "revoked" });
    // Revocation seen earlier in this session stands while a recheck fails.
    expect(
      adminAccessState({
        data: ineligible,
        error: unavailable,
        status: "error",
      }),
    ).toEqual({ status: "revoked" });
  });
});

describe("adminAccessNavigation", () => {
  it("offers only unrestricted destinations while loading", () => {
    expect(hrefs({ error: null, status: "pending" })).toEqual(unrestricted);
  });

  it("filters by the snapshot when ready or stale", () => {
    const expected = [...unrestricted, "/users"].sort();
    expect(
      hrefs({
        data: eligible(["users.read"]),
        error: null,
        status: "success",
      }).sort(),
    ).toEqual(expected);
    expect(
      hrefs({
        data: eligible(["users.read"]),
        error: unavailable,
        status: "error",
      }).sort(),
    ).toEqual(expected);
  });

  it("reflects permissions granted or revoked during the session", () => {
    const before = hrefs({
      data: eligible(["users.read"]),
      error: null,
      status: "success",
    });
    const granted = hrefs({
      data: eligible(["audit.read", "users.read"]),
      error: null,
      status: "success",
    });
    const revoked = hrefs({
      data: eligible([]),
      error: null,
      status: "success",
    });

    expect(before).not.toContain("/audit");
    expect(granted).toContain("/audit");
    expect(revoked).not.toContain("/users");
    expect(revoked).toEqual(unrestricted);
  });

  it("omits Providers without a permission snapshot after a failure", () => {
    expect(hrefs({ error: unavailable, status: "error" })).toEqual(
      allHrefs.filter((href) => href !== "/providers"),
    );
  });

  it("offers nothing to a revoked account", () => {
    expect(
      hrefs({
        data: { isAdminPortalEligible: false, permissions: [], roles: [] },
        error: null,
        status: "success",
      }),
    ).toEqual([]);
  });
});

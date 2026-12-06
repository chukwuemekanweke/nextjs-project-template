import { describe, expect, it } from "vitest";
import {
  ADMIN_PORTAL_ROLES,
  evaluateAdminAdmission,
  isAdminPortalAccessToken,
} from "./admin-admission";

const ROLE_URI = "http://schemas.microsoft.com/ws/2008/06/identity/claims/role";

function token(payload: Record<string, unknown>): string {
  return `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;
}

describe("admin portal admission", () => {
  it("lists exactly the backend's four seeded administrative roles", () => {
    expect(ADMIN_PORTAL_ROLES).toEqual([
      "Administrator",
      "ComplianceOfficer",
      "FinanceOfficer",
      "SupportAgent",
    ]);
  });

  it.each(ADMIN_PORTAL_ROLES)("admits a %s", (role) => {
    expect(evaluateAdminAdmission(token({ role }))).toEqual({
      admitted: true,
      roles: [role],
    });
    expect(isAdminPortalAccessToken(token({ role }))).toBe(true);
  });

  it("admits multiple administrative roles and reports them in catalogue order", () => {
    expect(
      evaluateAdminAdmission(
        token({ role: ["SupportAgent", "FinanceOfficer", "SupportAgent"] }),
      ),
    ).toEqual({ admitted: true, roles: ["FinanceOfficer", "SupportAgent"] });
  });

  it("admits a customer who also holds an administrative role (mixed claims)", () => {
    expect(
      evaluateAdminAdmission(
        token({ role: ["Customer", "ComplianceOfficer"] }),
      ),
    ).toEqual({ admitted: true, roles: ["ComplianceOfficer"] });
  });

  it.each([
    { roles: ["Customer", "Administrator"] },
    { [ROLE_URI]: "FinanceOfficer" },
    { [ROLE_URI]: ["Customer", "SupportAgent"] },
    { role: "Customer", roles: ["SupportAgent"] },
  ])("accepts the supported role claim shapes: %j", (payload) => {
    expect(isAdminPortalAccessToken(token(payload))).toBe(true);
  });

  it.each([
    ["a customer-only account", { role: "Customer" }],
    ["a customer with several non-admin roles", { role: ["Customer", "User"] }],
    ["an empty role list", { role: [] }],
    ["an unknown role", { role: "Auditor" }],
  ])("denies %s", (_, payload) => {
    expect(evaluateAdminAdmission(token(payload))).toEqual({
      admitted: false,
      reason: "no_admin_role",
    });
  });

  it("matches role names exactly, as the backend catalogue does", () => {
    for (const role of ["administrator", "ADMINISTRATOR", " Administrator"]) {
      expect(isAdminPortalAccessToken(token({ role })), role).toBe(false);
    }
  });

  it("denies a token without any role claim", () => {
    expect(
      evaluateAdminAdmission(token({ email: "admin@example.com", sub: "1" })),
    ).toEqual({ admitted: false, reason: "missing_role_claim" });
  });

  it.each([
    { role: 7 },
    { role: null },
    { role: { name: "Administrator" } },
    { role: ["Administrator", 7] },
    { role: "Administrator", roles: { admin: true } },
    { [ROLE_URI]: true },
  ])("fails closed on a malformed role claim: %j", (payload) => {
    expect(evaluateAdminAdmission(token(payload))).toEqual({
      admitted: false,
      reason: "invalid_role_claim",
    });
  });

  it.each([
    "not-a-token",
    "",
    "a.b",
    "header.!!!.signature",
    token([] as never),
  ])("denies an undecodable token: %j", (accessToken) => {
    expect(evaluateAdminAdmission(accessToken)).toEqual({
      admitted: false,
      reason: "invalid_token",
    });
  });
});

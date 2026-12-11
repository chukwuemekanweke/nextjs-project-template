import { decodeAccessTokenPayload } from "@template/api-client/authentication";

/**
 * The backend's seeded administrative roles (`ApplicationRoles.All`). Holding
 * any one of them admits a session to the Admin Portal. Admission is not
 * authorization: what an admitted session may read or change is decided by
 * the backend's permission policies on every request, from current role
 * membership. This list is the portal's only copy of the role names, and it
 * maps no role to any permission.
 *
 * Known coupling: this list mirrors the backend's role catalogue and must
 * change with it. The backend's access token carries no admission or
 * eligibility claim (only `sub`, `sid`, `jti`, `email`, `stakeholder_id` and
 * `role`), so the role names are the only local signal for sign-in, the proxy
 * and refresh; calling `me/permissions` from the proxy on every navigation is
 * deliberately avoided. The backend's own `isAdminPortalEligible` (same rule)
 * is consumed by the shell, which ends the session when it turns false. The
 * planned migration is a backend-issued eligibility claim, read here in place
 * of this list once the backend contract provides one.
 */
export const ADMIN_PORTAL_ROLES = [
  "Administrator",
  "ComplianceOfficer",
  "FinanceOfficer",
  "SupportAgent",
] as const;

export type AdminPortalRole = (typeof ADMIN_PORTAL_ROLES)[number];

/**
 * JWT claim names that may carry roles: the backend issues `role` (one claim
 * per role, so a string or an array once decoded); `roles` and the ASP.NET
 * role-claim URI are accepted for compatibility with other issuers' shapes.
 */
const ROLE_CLAIMS = [
  "role",
  "roles",
  "http://schemas.microsoft.com/ws/2008/06/identity/claims/role",
] as const;

export type AdminAdmission =
  | Readonly<{ admitted: true; roles: readonly AdminPortalRole[] }>
  | Readonly<{
      admitted: false;
      /**
       * `invalid_token`: not a decodable JWT. `missing_role_claim`: no role
       * claim at all. `invalid_role_claim`: a role claim that is not a string
       * or an array of strings. `no_admin_role`: only non-administrative roles
       * (an ordinary customer).
       */
      reason:
        | "invalid_token"
        | "missing_role_claim"
        | "invalid_role_claim"
        | "no_admin_role";
    }>;

/**
 * Decides whether an access token's role claims admit it to the Admin Portal.
 * Fails closed: a malformed token or role claim is rejected even when another
 * claim names an administrative role. Role names match the backend catalogue
 * exactly (ordinal), as the backend compares them.
 */
export function evaluateAdminAdmission(accessToken: string): AdminAdmission {
  const payload = decodeAccessTokenPayload(accessToken);
  if (!payload) {
    return { admitted: false, reason: "invalid_token" };
  }

  const claimed: string[] = [];
  let hasRoleClaim = false;
  for (const claim of ROLE_CLAIMS) {
    if (!(claim in payload)) continue;
    hasRoleClaim = true;
    const roles = readRoleClaim(payload[claim]);
    if (!roles) {
      return { admitted: false, reason: "invalid_role_claim" };
    }
    claimed.push(...roles);
  }
  if (!hasRoleClaim) {
    return { admitted: false, reason: "missing_role_claim" };
  }

  const roles = ADMIN_PORTAL_ROLES.filter((role) => claimed.includes(role));
  return roles.length > 0
    ? { admitted: true, roles }
    : { admitted: false, reason: "no_admin_role" };
}

/** Whether the access token's role claims admit it to the Admin Portal. */
export function isAdminPortalAccessToken(accessToken: string): boolean {
  return evaluateAdminAdmission(accessToken).admitted;
}

function readRoleClaim(value: unknown): readonly string[] | undefined {
  if (typeof value === "string") return [value];
  if (Array.isArray(value) && value.every((role) => typeof role === "string")) {
    return value as string[];
  }
  return undefined;
}

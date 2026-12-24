import type { CurrentPermissionsResponse } from "@template/api-client/authentication";
import {
  visibleAdminNavigation,
  type AdminNavigationGroup,
} from "@/config/navigation";

/*
 * What the shell knows about the signed-in administrator's access, from the
 * one shared `GET /authentication/me/permissions` read. Navigation is only a
 * convenience: every protected endpoint still authorizes each request.
 *
 * - `loading`: the first read for this session is in flight.
 * - `ready`: an eligible administrator's current permissions (possibly none).
 * - `stale`: a background revalidation failed; the last successful snapshot
 *   of this session is kept rather than widening the navigation.
 * - `unavailable`: no snapshot and the read failed. Nothing is inferred from
 *   the failure: not "no permissions" and not "ineligible".
 * - `revoked`: the backend answered `isAdminPortalEligible: false`, so the
 *   account may no longer use the Admin Portal and the session must end.
 *
 * The query cache is cleared at sign-in and at logout, and every session
 * expiry reloads the page, so a snapshot always belongs to the session that
 * fetched it.
 */
export type AdminAccessState =
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "ready"; snapshot: CurrentPermissionsResponse }>
  | Readonly<{
      status: "stale";
      snapshot: CurrentPermissionsResponse;
      error: unknown;
    }>
  | Readonly<{ status: "unavailable"; error: unknown }>
  | Readonly<{ status: "revoked" }>;

/** The parts of the permissions query result the shell depends on. */
export type CurrentPermissionsRead = Readonly<{
  data?: CurrentPermissionsResponse;
  error: unknown;
  status: "pending" | "error" | "success";
}>;

export function adminAccessState(
  read: CurrentPermissionsRead,
): AdminAccessState {
  const { data } = read;
  if (data?.isAdminPortalEligible === false) {
    return { status: "revoked" };
  }
  if (read.status === "error") {
    return data
      ? { error: read.error, snapshot: data, status: "stale" }
      : { error: read.error, status: "unavailable" };
  }
  return data ? { snapshot: data, status: "ready" } : { status: "loading" };
}

/**
 * The navigation for an access state. While the first read is loading only
 * unrestricted destinations show (no item appears and then disappears). With
 * a snapshot, items the caller's permissions do not cover are hidden. With
 * no snapshot after a failure, destinations that require a known grant stay
 * hidden. The other destinations continue to rely on backend authorization.
 */
export function adminAccessNavigation(
  access: AdminAccessState,
): readonly AdminNavigationGroup[] {
  switch (access.status) {
    case "ready":
    case "stale":
      return visibleAdminNavigation(access.snapshot.permissions);
    case "unavailable":
      return visibleAdminNavigation(undefined);
    case "loading":
      return visibleAdminNavigation([]);
    case "revoked":
      return [];
  }
}

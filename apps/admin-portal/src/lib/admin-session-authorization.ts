import "server-only";

import type { ApiTransport } from "@template/api-client";
import {
  logout,
  type SessionTokenResponse,
} from "@template/api-client/authentication";
import type { NextResponse } from "next/server";
import { isAdminPortalAccessToken } from "./admin-admission";
import { bffProblem } from "./api-route-error";
import { clearSessionCookies } from "./session-cookies";

/**
 * Ends a backend session that was issued but not admitted, best effort. The
 * rejected tokens are never persisted or returned to the browser, so a failed
 * logout call leaves nothing usable behind on the client.
 */
export async function logoutRejectedAdminSession(
  client: ApiTransport,
  accessToken: string,
): Promise<void> {
  try {
    await logout(client, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
  } catch {
    // The rejected session is never persisted or returned to the browser.
  }
}

/**
 * Admission for a newly issued session (password, Google or two-factor
 * sign-in, and BFF refresh). Returns `undefined` when the session may be
 * stored, otherwise a 403 that clears the session cookies. Admission is the
 * same decision the proxy applies (`admin-admission.ts`).
 */
export async function rejectUnauthorizedAdminSession(
  client: ApiTransport,
  session: SessionTokenResponse,
): Promise<NextResponse | undefined> {
  if (isAdminPortalAccessToken(session.accessToken)) {
    return undefined;
  }

  await logoutRejectedAdminSession(client, session.accessToken);

  const response = bffProblem(
    403,
    "Admin access required",
    "forbidden",
    "This account is not authorized to use the admin portal.",
  );
  clearSessionCookies(response);
  return response;
}

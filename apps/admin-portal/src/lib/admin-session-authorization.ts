import "server-only";

import type { ApiTransport } from "@template/api-client";
import {
  logout,
  type SessionTokenResponse,
} from "@template/api-client/authentication";
import type { NextResponse } from "next/server";
import { serverEnv } from "@/config/server-env";
import { hasRequiredAdminRole } from "./admin-authorization";
import { bffProblem } from "./api-route-error";
import { clearSessionCookies } from "./session-cookies";

export async function rejectUnauthorizedAdminSession(
  client: ApiTransport,
  session: SessionTokenResponse,
): Promise<NextResponse | undefined> {
  if (
    hasRequiredAdminRole(session.accessToken, serverEnv.ADMIN_REQUIRED_ROLE)
  ) {
    return undefined;
  }

  try {
    await logout(client, {
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
  } catch {
    // The rejected session is never persisted or returned to the browser.
  }

  const response = bffProblem(
    403,
    "Admin access required",
    "forbidden",
    "This account is not authorized to use the admin portal.",
  );
  clearSessionCookies(response);
  return response;
}

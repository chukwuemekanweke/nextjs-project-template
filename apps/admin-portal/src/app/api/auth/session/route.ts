import {
  logout,
  signIn,
  type SignInMutationRequest,
} from "@template/api-client/authentication";
import { isApiError } from "@template/api-client";
import { NextResponse } from "next/server";
import { rejectUnauthorizedAdminSession } from "@/lib/admin-session-authorization";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { clearSessionCookies, setSessionCookies } from "@/lib/session-cookies";
import {
  clearTwoFactorChallengeCookie,
  setTwoFactorChallengeCookie,
} from "@/lib/two-factor-challenge-cookies";

/*
 * Password sign-in. An MFA-enrolled account gets an opaque challenge, kept
 * only in an HttpOnly cookie; the browser learns only that a second factor
 * is due and when the challenge expires. Admin role admission runs once a
 * session exists, so after the second factor for MFA accounts.
 */
export async function POST(request: Request) {
  try {
    const client = await createAppServerApiClient({ authenticated: false });
    const session = await signIn(
      client,
      (await request.json()) as SignInMutationRequest,
    );
    if (session.outcome === "two_factor_required") {
      const response = NextResponse.json({
        expiresAtUtc: session.challengeExpiresAtUtc,
        status: "two_factor_required",
      });
      clearSessionCookies(response);
      setTwoFactorChallengeCookie(response, session);
      return response;
    }
    const rejection = await rejectUnauthorizedAdminSession(client, session);
    if (rejection) {
      clearTwoFactorChallengeCookie(rejection);
      return rejection;
    }
    const response = NextResponse.json({
      expiresAtUtc: session.expiresAtUtc,
      status: "authenticated",
      tokenType: session.tokenType,
    });
    setSessionCookies(response, session);
    clearTwoFactorChallengeCookie(response);
    return response;
  } catch (error) {
    return apiRouteError(error);
  }
}

export async function DELETE() {
  let backendRevocation: "already_inactive" | "confirmed" | "unconfirmed" =
    "unconfirmed";
  try {
    const client = await createAppServerApiClient();
    await logout(client);
    backendRevocation = "confirmed";
  } catch (error) {
    if (isApiError(error) && error.code === "session_inactive") {
      backendRevocation = "already_inactive";
    }
  }
  const response = NextResponse.json(
    { backendRevocation, localCleanup: "confirmed" },
    { headers: { "cache-control": "no-store" } },
  );
  clearSessionCookies(response);
  clearTwoFactorChallengeCookie(response);
  return response;
}

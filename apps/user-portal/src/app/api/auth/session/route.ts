import {
  logout,
  signIn,
  type SignInMutationRequest,
} from "@template/api-client/authentication";
import { isApiError } from "@template/api-client";
import { NextResponse } from "next/server";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { clearSessionCookies, setSessionCookies } from "@/lib/session-cookies";
import {
  clearTwoFactorChallengeCookie,
  setTwoFactorChallengeCookie,
} from "@/lib/two-factor-challenge-cookies";
import {
  isAuthenticatedSessionResponse,
  safeSessionResponse,
  safeTwoFactorRequiredResponse,
} from "@/lib/two-factor-bff";

export async function POST(request: Request) {
  try {
    const client = await createAppServerApiClient({ authenticated: false });
    const result = await signIn(
      client,
      (await request.json()) as SignInMutationRequest,
    );
    if (!isAuthenticatedSessionResponse(result)) {
      const response = NextResponse.json(safeTwoFactorRequiredResponse(result));
      clearSessionCookies(response);
      setTwoFactorChallengeCookie(
        response,
        result.challenge,
        result.challengeExpiresAtUtc,
      );
      return response;
    }

    const response = NextResponse.json(safeSessionResponse(result));
    setSessionCookies(response, result);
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

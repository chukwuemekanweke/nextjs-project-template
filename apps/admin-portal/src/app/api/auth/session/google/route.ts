import {
  signInWithGoogle,
  type SignInWithGoogleMutationRequest,
} from "@template/api-client/authentication";
import { NextResponse } from "next/server";
import { rejectUnauthorizedAdminSession } from "@/lib/admin-session-authorization";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { clearSessionCookies, setSessionCookies } from "@/lib/session-cookies";
import {
  clearTwoFactorChallengeCookie,
  setTwoFactorChallengeCookie,
} from "@/lib/two-factor-challenge-cookies";

export async function POST(request: Request) {
  try {
    const client = await createAppServerApiClient({ authenticated: false });
    const result = await signInWithGoogle(
      client,
      (await request.json()) as SignInWithGoogleMutationRequest,
    );
    if (result.outcome === "two_factor_required") {
      const response = NextResponse.json({
        expiresAtUtc: result.challengeExpiresAtUtc,
        status: "two_factor_required",
      });
      clearSessionCookies(response);
      setTwoFactorChallengeCookie(response, result);
      return response;
    }
    if (result.outcome !== "authenticated") {
      return NextResponse.json({ status: result.outcome }, { status: 409 });
    }
    const rejection = await rejectUnauthorizedAdminSession(client, result);
    if (rejection) {
      clearTwoFactorChallengeCookie(rejection);
      return rejection;
    }
    const response = NextResponse.json({
      expiresAtUtc: result.expiresAtUtc,
      status: "authenticated",
      tokenType: result.tokenType,
    });
    setSessionCookies(response, result);
    clearTwoFactorChallengeCookie(response);
    return response;
  } catch (error) {
    return apiRouteError(error);
  }
}

import { isApiError } from "@template/api-client";
import {
  completeTwoFactorChallenge,
  type TwoFactorVerificationMethod,
} from "@template/api-client/authentication";
import { NextResponse } from "next/server";
import { rejectUnauthorizedAdminSession } from "@/lib/admin-session-authorization";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { setSessionCookies } from "@/lib/session-cookies";
import {
  clearTwoFactorChallengeCookie,
  getTwoFactorChallengeCookie,
  isTerminalTwoFactorChallengeCode,
} from "@/lib/two-factor-challenge-cookies";

/*
 * Second sign-in step. The browser sends only the code and its method; the
 * challenge comes from the HttpOnly cookie. Admin role admission is applied
 * to the resulting session before any session cookie is set.
 */

const PROOF_FORMATS: Readonly<Record<TwoFactorVerificationMethod, RegExp>> = {
  authenticator: /^\d{6}$/,
  recovery_code: /^[A-Z0-9]{10}$/,
};

function invalidChallengeResponse() {
  const response = NextResponse.json(
    {
      code: "two_factor_challenge_invalid",
      status: 400,
      title: "Invalid two-factor challenge",
    },
    { status: 400 },
  );
  clearTwoFactorChallengeCookie(response);
  return response;
}

function readProof(
  body: unknown,
): { code: string; verificationMethod: TwoFactorVerificationMethod } | null {
  if (!body || typeof body !== "object") return null;
  const { code, verificationMethod } = body as Record<string, unknown>;
  if (
    (verificationMethod !== "authenticator" &&
      verificationMethod !== "recovery_code") ||
    typeof code !== "string" ||
    !PROOF_FORMATS[verificationMethod].test(code)
  ) {
    return null;
  }
  return { code, verificationMethod };
}

export async function POST(request: Request) {
  const challenge = await getTwoFactorChallengeCookie();
  if (!challenge) return invalidChallengeResponse();

  const proof = readProof(await request.json().catch(() => null));
  if (!proof) {
    return NextResponse.json(
      {
        code: "invalid_two_factor_code",
        status: 400,
        title: "Invalid verification code",
      },
      { status: 400 },
    );
  }

  try {
    const client = await createAppServerApiClient({ authenticated: false });
    const session = await completeTwoFactorChallenge(client, {
      challenge: challenge.challenge,
      ...proof,
    });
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
    const response = apiRouteError(error);
    if (
      isApiError(error) &&
      (isTerminalTwoFactorChallengeCode(error.code) || error.status === 410)
    ) {
      clearTwoFactorChallengeCookie(response);
    }
    return response;
  }
}

export async function DELETE() {
  const response = new NextResponse(null, { status: 204 });
  clearTwoFactorChallengeCookie(response);
  return response;
}

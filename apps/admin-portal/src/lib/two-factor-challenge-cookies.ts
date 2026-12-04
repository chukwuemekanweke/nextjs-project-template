import "server-only";

import type { TwoFactorRequiredResponse } from "@template/api-client/authentication";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import {
  expiredTwoFactorChallengeCookie,
  TWO_FACTOR_CHALLENGE_COOKIE,
  twoFactorChallengeCookie,
} from "./two-factor-challenge-cookie-policy";

export { TWO_FACTOR_CHALLENGE_COOKIE };

export type TwoFactorChallengeCookie = Readonly<{
  challenge: string;
  expiresAtUtc: string;
}>;

const TERMINAL_CHALLENGE_CODES = new Set([
  "two_factor_challenge_consumed",
  "two_factor_challenge_exhausted",
  "two_factor_challenge_expired",
  "two_factor_challenge_invalid",
]);

/** A challenge error after which the stored challenge can never succeed. */
export function isTerminalTwoFactorChallengeCode(
  code: string | undefined,
): boolean {
  return code !== undefined && TERMINAL_CHALLENGE_CODES.has(code);
}

export async function getTwoFactorChallengeCookie(): Promise<
  TwoFactorChallengeCookie | undefined
> {
  const value = (await cookies()).get(TWO_FACTOR_CHALLENGE_COOKIE)?.value;
  if (!value) return undefined;
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    );
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof (parsed as { challenge?: unknown }).challenge !== "string" ||
      typeof (parsed as { expiresAtUtc?: unknown }).expiresAtUtc !== "string"
    ) {
      return undefined;
    }
    const challenge = parsed as TwoFactorChallengeCookie;
    const expiresAt = Date.parse(challenge.expiresAtUtc);
    return Number.isFinite(expiresAt) && expiresAt > Date.now()
      ? challenge
      : undefined;
  } catch {
    return undefined;
  }
}

export function setTwoFactorChallengeCookie(
  response: NextResponse,
  { challenge, challengeExpiresAtUtc }: TwoFactorRequiredResponse,
): void {
  const value = Buffer.from(
    JSON.stringify({ challenge, expiresAtUtc: challengeExpiresAtUtc }),
    "utf8",
  ).toString("base64url");
  response.cookies.set(
    TWO_FACTOR_CHALLENGE_COOKIE,
    value,
    twoFactorChallengeCookie(challengeExpiresAtUtc),
  );
}

export function clearTwoFactorChallengeCookie(response: NextResponse): void {
  response.cookies.set(
    TWO_FACTOR_CHALLENGE_COOKIE,
    "",
    expiredTwoFactorChallengeCookie,
  );
}

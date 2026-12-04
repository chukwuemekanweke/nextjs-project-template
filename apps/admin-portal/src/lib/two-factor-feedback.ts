import type { SignInFeedback } from "./sign-in-feedback";

/*
 * Safe copy for the second sign-in step. Only the stable error `code` and
 * the HTTP status are read; backend detail text is never shown.
 */

const TERMINAL_CODES = new Set([
  "two_factor_challenge_consumed",
  "two_factor_challenge_exhausted",
  "two_factor_challenge_expired",
  "two_factor_challenge_invalid",
]);

export type TwoFactorFeedback = SignInFeedback &
  Readonly<{
    /** The challenge can never succeed; the password step must run again. */
    restartRequired: boolean;
  }>;

export function twoFactorFeedback(
  status: number,
  code: string | undefined,
): TwoFactorFeedback {
  if ((code && TERMINAL_CODES.has(code)) || status === 410) {
    return {
      message:
        "This verification request expired or is no longer valid. Sign in again to continue.",
      restartRequired: true,
      title: "Verification expired",
      variant: "warning",
    };
  }
  if (status === 403) {
    return {
      message: "This account is not authorized to use the admin portal.",
      restartRequired: true,
      title: "Access denied",
      variant: "error",
    };
  }
  if (code === "account_locked" || status === 423) {
    return {
      message: "This account is temporarily locked. Try again later.",
      restartRequired: true,
      title: "Account locked",
      variant: "error",
    };
  }
  if (code === "rate_limited" || status === 429) {
    return {
      message: "Too many verification attempts. Wait a moment and try again.",
      restartRequired: false,
      title: "Too many requests",
      variant: "warning",
    };
  }
  if (code === "invalid_two_factor_code" || status === 400 || status === 401) {
    return {
      message: "That code didn't work. Check it and try again.",
      restartRequired: false,
      title: "Incorrect code",
      variant: "error",
    };
  }
  return {
    message: "Verification is temporarily unavailable. Try again.",
    restartRequired: false,
    title: "Verification unavailable",
    variant: "error",
  };
}

/** Reads only the stable `code` from an untrusted error body. */
export async function readErrorCode(
  response: Response,
): Promise<string | undefined> {
  try {
    const body: unknown = await response.json();
    const code =
      body && typeof body === "object"
        ? (body as { code?: unknown }).code
        : undefined;
    return typeof code === "string" ? code : undefined;
  } catch {
    return undefined;
  }
}

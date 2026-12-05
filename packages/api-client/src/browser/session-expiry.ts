/*
 * Which 401 responses mean "the session expired". Every backend 401 is a
 * coded problem; only these generic codes describe the access token or
 * session. Any other code (`mfa_verification_failed`,
 * `invalid_two_factor_code`, ...) is a domain answer: refreshing and
 * resending would replay a one-time code. An uncoded or unreadable 401
 * (an older backend or a proxy) is still treated as an expired session.
 */
export const SESSION_EXPIRED_CODES: ReadonlySet<string> = new Set([
  "authentication_required",
  "invalid_access_token",
]);

export async function isSessionAuthenticationFailure(
  response: Response,
): Promise<boolean> {
  try {
    const payload = (await response.json()) as { code?: unknown } | null;
    const code = payload?.code;
    return typeof code !== "string" || SESSION_EXPIRED_CODES.has(code);
  } catch {
    return true;
  }
}

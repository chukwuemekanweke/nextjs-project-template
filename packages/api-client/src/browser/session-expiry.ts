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

/**
 * The backend's `403 session_inactive`: the access token is still valid but
 * its session was revoked or has ended (logout elsewhere, an administrative
 * lock or session revocation). The refresh token belongs to the same
 * session, so refreshing cannot help; the session is over.
 */
export const SESSION_INACTIVE_CODE = "session_inactive";

/**
 * Whether a response says the session itself has been revoked. Only an
 * explicit `403 session_inactive` qualifies: an ordinary `403 forbidden`
 * (or an uncoded 403) is a permission answer and never ends the session.
 */
export async function isSessionRevocation(
  response: Response,
): Promise<boolean> {
  if (response.status !== 403) return false;
  try {
    const payload = (await response.json()) as { code?: unknown } | null;
    return payload?.code === SESSION_INACTIVE_CODE;
  } catch {
    return false;
  }
}

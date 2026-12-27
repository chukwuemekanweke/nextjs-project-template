export type BackendRevocationStatus =
  "already_inactive" | "confirmed" | "unconfirmed";

export interface SessionLogoutResult {
  backendRevocation: BackendRevocationStatus;
  localCleanup: "confirmed";
}

export function isLogoutConfirmed(result: SessionLogoutResult): boolean {
  return result.backendRevocation !== "unconfirmed";
}

export async function readSessionLogoutResult(
  response: Response,
): Promise<SessionLogoutResult | undefined> {
  if (!response.ok) return undefined;
  // Backward compatibility for independently deployed older BFFs. Current
  // routes always return the explicit JSON contract below.
  if (response.status === 204) {
    return { backendRevocation: "unconfirmed", localCleanup: "confirmed" };
  }
  try {
    const result = (await response.json()) as Partial<SessionLogoutResult>;
    if (
      result.localCleanup === "confirmed" &&
      (result.backendRevocation === "confirmed" ||
        result.backendRevocation === "already_inactive" ||
        result.backendRevocation === "unconfirmed")
    ) {
      return result as SessionLogoutResult;
    }
  } catch {
    // Older BFF responses are not proof of backend revocation.
  }
  return undefined;
}

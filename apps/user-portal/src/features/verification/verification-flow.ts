import { isApiError } from "@template/api-client";
import type { StartKycVerificationMutationResponse } from "@template/api-client/kyc";

export function safeVerificationUrl(
  value: string | null,
  trustedProviderHosts: readonly string[],
): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !trustedProviderHosts.includes(url.hostname.toLowerCase())
    ) {
      return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

export function describeKycStartError(error: unknown): string {
  if (!isApiError(error)) {
    return "Verification could not be started. Check your connection and try again.";
  }
  // Stable problem codes first; the statuses below are the fallback.
  switch (error.code) {
    case "kyc_profile_incomplete":
      return "Add your first and last name in Profile before starting verification.";
    case "kyc_already_verified":
      return "Your identity is already verified. Refreshing the latest status.";
    case "kyc_provider_unavailable":
      return "The verification service is unavailable right now. Try again shortly.";
    case "stakeholder_not_found":
      return "Your profile is not ready for verification yet. Try again later.";
  }
  switch (error.status) {
    case 400:
      return "Add your first and last name in Profile before starting verification.";
    case 404:
      return "Your profile is not ready for verification yet. Try again later.";
    case 409:
      return "Your verification state changed. Refreshing the latest status.";
    case 503:
      return "Your verification session is unavailable or still being prepared. Try again shortly.";
    default:
      return error.status === 401
        ? "Your session has expired. Sign in again to continue verification."
        : "Verification could not be started. Try again.";
  }
}

export type VerificationStartOutcome =
  | Readonly<{ type: "ignored" }>
  | Readonly<{ type: "redirect"; href: string }>
  | Readonly<{ type: "preparing" }>
  | Readonly<{ type: "error"; message: string }>;

/**
 * Runs at most one start/resume request at a time and navigates only to a
 * backend-returned HTTPS URL. The backend remains the duplicate-flow guard.
 */
export function createVerificationStarter({
  navigate,
  start,
  trustedProviderHosts,
}: Readonly<{
  navigate: (href: string) => void;
  start: () => Promise<StartKycVerificationMutationResponse>;
  trustedProviderHosts: readonly string[];
}>) {
  let inFlight = false;
  return {
    get inFlight() {
      return inFlight;
    },
    async run(): Promise<VerificationStartOutcome> {
      if (inFlight) return { type: "ignored" };
      inFlight = true;
      try {
        const response = await start();
        const href = safeVerificationUrl(
          response.verificationUrl,
          trustedProviderHosts,
        );
        if (!href) return { type: "preparing" };
        navigate(href);
        return { href, type: "redirect" };
      } catch (error) {
        return { message: describeKycStartError(error), type: "error" };
      } finally {
        inFlight = false;
      }
    },
  };
}

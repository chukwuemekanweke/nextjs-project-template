import { isApiError } from "@template/api-client";
import type {
  RecoveryCodesResponse,
  TwoFactorProofRequest,
  VerifyTwoFactorEnrollmentRequest,
} from "@template/api-client/authentication";
import type { EnrollmentValues } from "@template/auth-ui";
import { z } from "zod";

/* ------------------------------------------------------------------------ */
/* Proof validation (6-digit TOTP or 10-char recovery code). Setup steps   */
/* and the enrollment schema live in @template/auth-ui.                     */
/* ------------------------------------------------------------------------ */

export const proofSchema = z.discriminatedUnion("verificationMethod", [
  z.object({
    code: z.string().regex(/^\d{6}$/, "Enter the six-digit code."),
    verificationMethod: z.literal("authenticator"),
  }),
  z.object({
    code: z
      .string()
      .regex(/^[A-Z0-9]{10}$/, "Enter the complete recovery code."),
    verificationMethod: z.literal("recovery_code"),
  }),
]);

export type ProofValues = z.infer<typeof proofSchema>;
export type ProofAction = "disable" | "regenerate";

/* ------------------------------------------------------------------------ */
/* Mutation outcomes                                                          */
/* ------------------------------------------------------------------------ */

export type Failure = { message: string; status: "failed" };

export async function verifyEnrollment(
  values: EnrollmentValues,
  verify: (
    request: VerifyTwoFactorEnrollmentRequest,
  ) => Promise<RecoveryCodesResponse>,
): Promise<{ codes: string[]; status: "verified" } | Failure> {
  try {
    const result = await verify(values);
    return { codes: result.recoveryCodes, status: "verified" };
  } catch (error) {
    return {
      message: twoFactorManagementError(
        error,
        "The authenticator code is incorrect.",
      ),
      status: "failed",
    };
  }
}

/**
 * Disable or regenerate with a proof (authenticator or recovery code). The
 * outcome is reported only after the backend accepts the proof.
 */
export async function submitTwoFactorProof(
  action: ProofAction,
  values: ProofValues,
  mutations: Readonly<{
    disable: (request: TwoFactorProofRequest) => Promise<unknown>;
    regenerate: (
      request: TwoFactorProofRequest,
    ) => Promise<RecoveryCodesResponse>;
  }>,
): Promise<
  { status: "disabled" } | { codes: string[]; status: "regenerated" } | Failure
> {
  try {
    if (action === "regenerate") {
      const result = await mutations.regenerate(values);
      return { codes: result.recoveryCodes, status: "regenerated" };
    }
    await mutations.disable(values);
    return { status: "disabled" };
  } catch (error) {
    return {
      message: twoFactorManagementError(
        error,
        "The verification code is incorrect.",
      ),
      status: "failed",
    };
  }
}

export function twoFactorManagementError(
  error: unknown,
  unauthorizedMessage?: string,
): string {
  if (isApiError(error)) {
    if (error.status === 401 && unauthorizedMessage) return unauthorizedMessage;
    if (error.status === 423) return "This account is temporarily locked.";
    if (error.status === 429) return "Too many attempts. Try again later.";
    if (error.safeMessage) return error.safeMessage;
  }
  return "Two-factor settings could not be updated. Try again.";
}

export function twoFactorStatusError(error: unknown): string {
  if (isApiError(error) && error.status === 403) {
    return "Your current session does not have permission to manage two-factor authentication. Sign out and sign in again. If the problem continues, contact support.";
  }
  return "Two-factor settings could not be loaded. Refresh and try again.";
}

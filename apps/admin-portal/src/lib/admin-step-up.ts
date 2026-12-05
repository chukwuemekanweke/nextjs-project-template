import "server-only";

import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import type { StepUpIntendedRequest } from "@template/api-client/admin-users";
import { bffProblem, invalidRequestProblem } from "./api-route-error";
import { createAppServerApiClient } from "./server-api";

/*
 * Shared admin step-up for privileged BFF mutations (CAF-FE-019 model).
 * The browser sends a fresh authenticator code to the same-origin BFF route;
 * the route verifies it for one operation and one exact canonical request
 * and attaches the resulting single-use proof as `X-Step-Up-Authorization`.
 * Proofs are never returned to the browser, stored, logged or reused, and a
 * failed mutation is never retried with the same proof.
 */

export const STEP_UP_AUTHORIZATION_HEADER = "X-Step-Up-Authorization";

/** The 6-digit code from the step-up header, or `null` when malformed. */
export function readAdminStepUpCode(request: Request): string | null {
  const code = request.headers.get(ADMIN_STEP_UP_CODE_HEADER)?.trim() ?? "";
  return /^\d{6}$/.test(code) ? code : null;
}

/**
 * Verifies `code` for `operation` and `intendedRequest`, then performs the
 * mutation once with the single-use proof header. The intended request
 * body must be the exact body `perform` sends.
 */
export async function withAdminStepUp<T>(options: {
  code: string;
  operation: string;
  intendedRequest: StepUpIntendedRequest;
  perform: (
    authorizationHeader: Readonly<Record<string, string>>,
  ) => Promise<T>;
}): Promise<T> {
  const client = await createAppServerApiClient();
  const proof = await client.adminUsers.verifyStepUp({
    code: options.code,
    intendedRequest: options.intendedRequest,
    operation: options.operation,
    verificationMethod: "authenticator",
  });
  return options.perform({
    [STEP_UP_AUTHORIZATION_HEADER]: proof.authorizationToken,
  });
}

/** 400 for a missing or malformed step-up code (nothing is verified). */
export function invalidStepUpResponse(): Response {
  return bffProblem(
    400,
    "A 6-digit authenticator code is required.",
    "mfa_verification_required",
  );
}

/** 400 `validation_failed` for input the BFF rejects before calling the API. */
export function invalidRequestResponse(title = "Invalid request"): Response {
  return invalidRequestProblem(title);
}

/** A trimmed audit reason of at most `maxLength` characters, or `null`. */
export function readAuditReason(
  value: unknown,
  maxLength: number,
): string | null {
  if (typeof value !== "string") return null;
  const reason = value.trim();
  return reason && reason.length <= maxLength ? reason : null;
}

const GUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isGuid(value: unknown): value is string {
  return typeof value === "string" && GUID_PATTERN.test(value);
}

/** Parses a JSON object body; anything else becomes `null`. */
export async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

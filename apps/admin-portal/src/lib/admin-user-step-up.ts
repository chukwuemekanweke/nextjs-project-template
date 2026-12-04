import "server-only";

import type {
  AdminSecurityMutationRequest,
  StepUpIntendedRequest,
} from "@template/api-client/admin-users";
import {
  readAuditReason,
  readJsonObject,
  withAdminStepUp,
} from "./admin-step-up";

export { STEP_UP_AUTHORIZATION_HEADER } from "./admin-step-up";

export type AdminUserActionInput = Readonly<{
  code: string;
  reason: string;
}>;

/**
 * `{ code, reason }` from a user-action body, or `null` (malformed JSON, a
 * code that is not six digits, or a missing or over-long reason). Nothing
 * is verified for a `null` result.
 */
export async function parseAdminUserAction(
  request: Request,
): Promise<AdminUserActionInput | null> {
  const input = await readJsonObject(request);
  if (!input || typeof input.code !== "string") return null;
  const code = input.code.replace(/\D/g, "");
  const reason = readAuditReason(input.reason, 500);
  if (code.length !== 6 || !reason) return null;
  return { code, reason };
}

/** User security actions on the shared `withAdminStepUp` flow. */
export async function withAdminUserStepUp<T>(options: {
  code: string;
  operation: string;
  intendedRequest: StepUpIntendedRequest;
  perform: (
    reason: AdminSecurityMutationRequest,
    authorizationHeader: Readonly<Record<string, string>>,
  ) => Promise<T>;
  reason: string;
}) {
  return withAdminStepUp({
    code: options.code,
    intendedRequest: options.intendedRequest,
    operation: options.operation,
    perform: (headers) => options.perform({ reason: options.reason }, headers),
  });
}

import "server-only";

import type {
  AdminSecurityMutationRequest,
  StepUpIntendedRequest,
} from "@template/api-client/admin-users";
import { withAdminStepUp } from "./admin-step-up";

export { STEP_UP_AUTHORIZATION_HEADER } from "./admin-step-up";

export type AdminUserActionInput = Readonly<{
  code: string;
  reason: string;
}>;

export async function parseAdminUserAction(request: Request) {
  const input = (await request.json()) as Partial<AdminUserActionInput>;
  const code = input.code?.replace(/\D/g, "") ?? "";
  const reason = input.reason?.trim() ?? "";
  if (code.length !== 6 || !reason || reason.length > 500) {
    return null;
  }
  return { code, reason } satisfies AdminUserActionInput;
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

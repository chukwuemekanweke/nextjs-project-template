import "server-only";

import type {
  AdminSecurityMutationRequest,
  StepUpIntendedRequest,
} from "@template/api-client/admin-users";
import { createAppServerApiClient } from "./server-api";

export const STEP_UP_AUTHORIZATION_HEADER = "X-Step-Up-Authorization";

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
  const client = await createAppServerApiClient();
  const proof = await client.adminUsers.verifyStepUp({
    code: options.code,
    intendedRequest: options.intendedRequest,
    operation: options.operation,
    verificationMethod: "authenticator",
  });
  return options.perform(
    { reason: options.reason },
    { [STEP_UP_AUTHORIZATION_HEADER]: proof.authorizationToken },
  );
}

import { ApiError } from "../client/api-error";
import { isValidFlowId } from "../client/flow-id";
import type { ApiResponseMetadata } from "../client/types";
import {
  authenticationOperations,
  type CurrentPermissionsResponse,
} from "./contracts";

/** The stable code of an `ApiError` for a response that breaks its contract. */
export const INVALID_RESPONSE_CODE = "invalid_response";

/**
 * Checks a `GET /authentication/me/permissions` body at runtime. The body
 * decides portal eligibility and navigation, so a malformed one is never
 * coerced (a missing list is not an empty grant, a missing flag is not
 * "ineligible"): it becomes a 502 `invalid_response` `ApiError`, which a
 * BFF passes on as a problem and the browser treats as an unavailable read.
 * Additional properties are kept, so additive backend changes still parse.
 */
export function parseCurrentPermissionsResponse(
  payload: unknown,
  response?: ApiResponseMetadata,
): CurrentPermissionsResponse {
  if (isCurrentPermissionsResponse(payload)) {
    return payload;
  }
  const flowId = response?.headers["x-flow-id"];
  throw new ApiError({
    code: INVALID_RESPONSE_CODE,
    flowId: isValidFlowId(flowId) ? flowId : undefined,
    kind: "unexpected",
    method: authenticationOperations.getCurrentPermissions.method,
    path: authenticationOperations.getCurrentPermissions.path,
    response,
    safeMessage: "The service returned an unexpected permissions response.",
    status: 502,
    title: "Invalid response",
  });
}

function isCurrentPermissionsResponse(
  value: unknown,
): value is CurrentPermissionsResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.isAdminPortalEligible === "boolean" &&
    isStringArray(candidate.permissions) &&
    isStringArray(candidate.roles)
  );
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

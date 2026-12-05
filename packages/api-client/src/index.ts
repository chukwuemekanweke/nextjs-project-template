export * from "./api-client";
export const TENANT_ID_HEADER = "X-Tenant-Id";
/**
 * Same-origin only: carries an administrator's fresh authenticator code from
 * the Admin Portal browser to its BFF route, which verifies it into a
 * single-use step-up proof. The BFF never forwards this header upstream.
 */
export const ADMIN_STEP_UP_CODE_HEADER = "X-Admin-Step-Up-Code";
export { ApiError, isApiError } from "./client/api-error";
export type {
  ApiErrorKind,
  ApiErrorOptions,
  ValidationErrors,
} from "./client/api-error";
export type {
  ApiOperationOptions,
  ApiRequest,
  ApiResponseMetadata,
  ApiTransport,
} from "./client/types";
export type * from "./contracts";

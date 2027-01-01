import { TENANT_ID_HEADER } from "@template/api-client";
import { createBrowserApiClient } from "@template/api-client/browser";
import { financialDocumentsOperations } from "@template/api-client/financial-documents";
import { authenticationOperations } from "@template/api-client/authentication";
import { kycOperations } from "@template/api-client/kyc";
import { profilesOperations } from "@template/api-client/profiles";
import { subscriptionsOperations } from "@template/api-client/subscriptions";

const PROFILE_BFF_PATH = "/api/profile";
const AVATAR_UPLOADS_BFF_PATH = "/api/profile/avatar/uploads";
const PASSWORD_BFF_PATH = "/api/security/password";
const REGISTRATION_BFF_PATH = "/api/auth/registrations";
const TWO_FACTOR_BFF_PATH = "/api/security/two-factor";
const SESSIONS_BFF_PATH = "/api/security/sessions";
const SECURITY_ACTIVITY_BFF_PATH = "/api/security/security-activity";
const PASSKEYS_BFF_PATH = "/api/security/passkeys";
const PASSKEY_BFF_ROUTES = new Map<string, string>([
  [authenticationOperations.listPasskeys.path, PASSKEYS_BFF_PATH],
  [
    authenticationOperations.createPasskeyRegistrationOptions.path,
    `${PASSKEYS_BFF_PATH}/registration-options`,
  ],
  [
    authenticationOperations.completePasskeyRegistration.path,
    `${PASSKEYS_BFF_PATH}/registrations`,
  ],
]);
const PASSKEY_CREDENTIAL_PATH =
  /^\/api\/v1\/authentication\/passkeys\/(?!(?:registration-options|registrations|authentication-options|authentication-completions)$)([^/]+)$/;
const PASSKEY_CREDENTIAL_METHODS = new Set<string>([
  authenticationOperations.renamePasskey.method,
  authenticationOperations.removePasskey.method,
]);
const TWO_FACTOR_BFF_ROUTES = new Map<string, string>([
  [authenticationOperations.getTwoFactorStatus.path, TWO_FACTOR_BFF_PATH],
  [
    authenticationOperations.setupTwoFactor.path,
    `${TWO_FACTOR_BFF_PATH}/setup`,
  ],
  [
    authenticationOperations.verifyTwoFactorEnrollment.path,
    `${TWO_FACTOR_BFF_PATH}/verify`,
  ],
  [
    authenticationOperations.regenerateRecoveryCodes.path,
    `${TWO_FACTOR_BFF_PATH}/recovery-codes`,
  ],
  [
    authenticationOperations.disableTwoFactor.path,
    `${TWO_FACTOR_BFF_PATH}/disable`,
  ],
]);
/**
 * Anonymous password-reset operations still use the same-origin BFF so the
 * email, one-time code and new password never go to a browser-built backend
 * URL, and the BFF can apply its enumeration-safe responses.
 */
const PASSWORD_RESET_BFF_ROUTES = new Map<string, string>([
  [
    authenticationOperations.requestPasswordReset.path,
    "/api/auth/password-resets",
  ],
  [
    authenticationOperations.completePasswordReset.path,
    "/api/auth/password-resets/completions",
  ],
]);
const COMPLETE_AVATAR_UPLOAD_PATH =
  /^\/api\/v1\/stakeholders\/me\/profile\/avatar\/uploads\/([^/]+)\/complete$/;
const BILLING_BFF_PREFIX = "/api/billing";
const KYC_BFF_ROUTES = new Map<string, string>([
  [kycOperations.getCurrentKycVerification.path, "/api/kyc"],
  [kycOperations.startKycVerification.path, "/api/kyc/start"],
]);
const BACKEND_VERSION_PREFIX = "/api/v1";
const SEGMENT = "[^/]+";
/**
 * Authenticated subscription operations are forwarded to same-origin BFF
 * routes. The public plan list is not listed and goes directly to the API.
 */
const SUBSCRIPTION_BFF_OPERATIONS = [
  subscriptionsOperations.listEligiblePaymentProviders,
  subscriptionsOperations.purchaseSubscription,
  subscriptionsOperations.getSubscriptionPurchaseStatus,
  subscriptionsOperations.getCurrentSubscription,
  subscriptionsOperations.getBillingHistory,
  subscriptionsOperations.cancelSubscriptionAtPeriodEnd,
].map(({ method, path }) => ({
  method,
  pattern: new RegExp(`^${path.replace(/\{[^}]+\}/g, SEGMENT)}$`),
}));
const FINANCIAL_DOCUMENT_BFF_OPERATIONS = Object.values(
  financialDocumentsOperations,
).map(({ method, path }) => ({
  method,
  pattern: new RegExp(`^${path.replace(/\{[^}]+\}/g, SEGMENT)}$`),
}));

function subscriptionBffPath(
  method: string | undefined,
  pathname: string,
): string | undefined {
  const matches = SUBSCRIPTION_BFF_OPERATIONS.some(
    (operation) =>
      operation.method === method && operation.pattern.test(pathname),
  );
  return matches
    ? `${BILLING_BFF_PREFIX}${pathname.slice(BACKEND_VERSION_PREFIX.length)}`
    : undefined;
}

function financialDocumentBffPath(
  method: string | undefined,
  pathname: string,
): string | undefined {
  const matches = FINANCIAL_DOCUMENT_BFF_OPERATIONS.some(
    (operation) =>
      operation.method === method && operation.pattern.test(pathname),
  );
  return matches
    ? `${BILLING_BFF_PREFIX}${pathname.slice(BACKEND_VERSION_PREFIX.length)}`
    : undefined;
}
const REVOKE_SESSION_PATH =
  /^\/api\/v1\/authentication\/sessions\/(?!others$)([^/]+)$/;

export function createUserPortalBrowserApi({
  apiBaseUrl,
  fetch,
  tenantId,
}: Readonly<{
  apiBaseUrl: string;
  fetch?: typeof globalThis.fetch;
  tenantId: string;
}>) {
  const fetchImplementation = fetch ?? globalThis.fetch;

  return createBrowserApiClient({
    baseUrl: apiBaseUrl,
    defaultHeaders: { [TENANT_ID_HEADER]: tenantId },
    fetch: (input, init) => {
      const requestUrl = new URL(input.toString());
      if (
        init?.method === authenticationOperations.signUp.method &&
        requestUrl.pathname === authenticationOperations.signUp.path
      ) {
        return fetchImplementation(REGISTRATION_BFF_PATH, {
          ...init,
          credentials: "same-origin",
        });
      }
      if (
        init?.method === "GET" &&
        /^\/api\/v1\/exports\/[^/]+(?:\/download)?$/.test(requestUrl.pathname)
      ) {
        return fetchImplementation(
          requestUrl.pathname.replace("/api/v1/", "/api/"),
          { ...init, credentials: "same-origin" },
        );
      }
      const passwordResetRoute = PASSWORD_RESET_BFF_ROUTES.get(
        requestUrl.pathname,
      );
      if (passwordResetRoute && init?.method === "POST") {
        return fetchImplementation(passwordResetRoute, {
          ...init,
          credentials: "same-origin",
        });
      }
      if (
        init?.method === authenticationOperations.changePassword.method &&
        requestUrl.pathname === authenticationOperations.changePassword.path
      ) {
        return fetchImplementation(PASSWORD_BFF_PATH, {
          ...init,
          credentials: "same-origin",
        });
      }
      const twoFactorRoute = TWO_FACTOR_BFF_ROUTES.get(requestUrl.pathname);
      if (twoFactorRoute) {
        return fetchImplementation(twoFactorRoute, {
          ...init,
          credentials: "same-origin",
        });
      }
      if (
        [profilesOperations.getProfile, profilesOperations.updateProfile].some(
          (operation) =>
            init?.method === operation.method &&
            requestUrl.pathname === operation.path,
        )
      ) {
        return fetchImplementation(PROFILE_BFF_PATH, {
          ...init,
          credentials: "same-origin",
        });
      }
      if (
        init?.method === profilesOperations.createAvatarUpload.method &&
        requestUrl.pathname === profilesOperations.createAvatarUpload.path
      ) {
        return fetchImplementation(AVATAR_UPLOADS_BFF_PATH, {
          ...init,
          credentials: "same-origin",
        });
      }

      const completeAvatarMatch = requestUrl.pathname.match(
        COMPLETE_AVATAR_UPLOAD_PATH,
      );
      if (
        init?.method === profilesOperations.completeAvatarUpload.method &&
        completeAvatarMatch
      ) {
        return fetchImplementation(
          `${AVATAR_UPLOADS_BFF_PATH}/${completeAvatarMatch[1]}/complete`,
          { ...init, credentials: "same-origin" },
        );
      }
      if (
        init?.method === authenticationOperations.listActiveSessions.method &&
        requestUrl.pathname === authenticationOperations.listActiveSessions.path
      ) {
        return fetchImplementation(SESSIONS_BFF_PATH, {
          ...init,
          credentials: "same-origin",
        });
      }
      if (
        init?.method === authenticationOperations.revokeOtherSessions.method &&
        requestUrl.pathname ===
          authenticationOperations.revokeOtherSessions.path
      ) {
        return fetchImplementation(`${SESSIONS_BFF_PATH}/others`, {
          ...init,
          credentials: "same-origin",
        });
      }
      const revokeSessionMatch = requestUrl.pathname.match(REVOKE_SESSION_PATH);
      if (
        init?.method === authenticationOperations.revokeSession.method &&
        revokeSessionMatch
      ) {
        return fetchImplementation(
          `${SESSIONS_BFF_PATH}/${revokeSessionMatch[1]}`,
          { ...init, credentials: "same-origin" },
        );
      }
      const passkeyRoute = PASSKEY_BFF_ROUTES.get(requestUrl.pathname);
      if (passkeyRoute) {
        return fetchImplementation(passkeyRoute, {
          ...init,
          credentials: "same-origin",
        });
      }
      const passkeyMatch = requestUrl.pathname.match(PASSKEY_CREDENTIAL_PATH);
      if (passkeyMatch && PASSKEY_CREDENTIAL_METHODS.has(init?.method ?? "")) {
        return fetchImplementation(`${PASSKEYS_BFF_PATH}/${passkeyMatch[1]}`, {
          ...init,
          credentials: "same-origin",
        });
      }
      if (
        init?.method === authenticationOperations.getSecurityActivity.method &&
        requestUrl.pathname ===
          authenticationOperations.getSecurityActivity.path
      ) {
        return fetchImplementation(
          `${SECURITY_ACTIVITY_BFF_PATH}${requestUrl.search}`,
          { ...init, credentials: "same-origin" },
        );
      }

      const billingRoute = subscriptionBffPath(
        init?.method,
        requestUrl.pathname,
      );
      if (billingRoute) {
        return fetchImplementation(`${billingRoute}${requestUrl.search}`, {
          ...init,
          credentials: "same-origin",
        });
      }

      const documentRoute = financialDocumentBffPath(
        init?.method,
        requestUrl.pathname,
      );
      if (documentRoute) {
        return fetchImplementation(`${documentRoute}${requestUrl.search}`, {
          ...init,
          credentials: "same-origin",
        });
      }

      const kycRoute = KYC_BFF_ROUTES.get(requestUrl.pathname);
      if (kycRoute) {
        return fetchImplementation(kycRoute, {
          ...init,
          credentials: "same-origin",
        });
      }

      return fetchImplementation(input, init);
    },
  });
}

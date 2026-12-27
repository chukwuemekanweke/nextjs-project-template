export {
  createBrowserApiClient,
  type BrowserApiClientConfiguration,
} from "./browser-client";
export {
  createBffSession,
  createBffSessionFetch,
  type BffSession,
  type BffSessionFetchOptions,
  type BrowserLocation,
} from "./bff-session-fetch";
export {
  isSessionAuthenticationFailure,
  isSessionRevocation,
  SESSION_EXPIRED_CODES,
  SESSION_INACTIVE_CODE,
} from "./session-expiry";
export {
  createRefreshCoordinatedFetch,
  createRefreshCoordinator,
  type RefreshCoordinatedFetchOptions,
  type RefreshCoordinator,
} from "./refresh-coordinated-fetch";
export {
  createBrowserSessionLifecycleCoordinator,
  type SessionLifecycleCoordinator,
  type SessionLifecycleEvent,
  type SessionLifecycleSnapshot,
} from "./session-lifecycle-coordination";
export {
  arrayBufferToBase64Url,
  base64UrlToArrayBuffer,
  classifyWebAuthnError,
  createPasskeyCredential,
  getPasskeyAssertion,
  isWebAuthnSupported,
  serializeAuthenticationCredential,
  serializeRegistrationCredential,
  toPublicKeyCredentialCreationOptions,
  toPublicKeyCredentialRequestOptions,
  WebAuthnCeremonyError,
  WebAuthnSerializationError,
  type WebAuthnCredential,
  type WebAuthnEnvironment,
  type WebAuthnFailureReason,
} from "./webauthn";

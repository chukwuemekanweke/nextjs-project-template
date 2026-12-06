import type { ApiOperationOptions, ApiTransport } from "../client";
import type {
  ChangePasswordMutationRequest,
  ChangePasswordMutationResponse,
  CheckEmailExistenceMutationRequest,
  CheckEmailExistenceMutationResponse,
  CompletePasskeyAuthenticationMutationRequest,
  CompletePasskeyAuthenticationMutationResponse,
  CompletePasskeyRegistrationMutationRequest,
  CompletePasskeyRegistrationMutationResponse,
  CompletePasswordResetMutationRequest,
  CompletePasswordResetMutationResponse,
  CreatePasskeyAuthenticationOptionsMutationResponse,
  CreatePasskeyRegistrationOptionsMutationRequest,
  CreatePasskeyRegistrationOptionsMutationResponse,
  ListPasskeysQueryResponse,
  PasskeyPathParams,
  RemovePasskeyMutationResponse,
  RenamePasskeyMutationRequest,
  RenamePasskeyMutationResponse,
  CompleteTwoFactorChallengeMutationRequest,
  CompleteTwoFactorChallengeMutationResponse,
  ConfirmEmailMutationRequest,
  ConfirmEmailMutationResponse,
  DisableTwoFactorMutationRequest,
  DisableTwoFactorMutationResponse,
  GetSecurityActivityQueryParams,
  GetSecurityActivityQueryResponse,
  LinkGoogleAccountMutationRequest,
  LinkGoogleAccountMutationResponse,
  ListActiveSessionsQueryResponse,
  RegenerateRecoveryCodesMutationRequest,
  RegenerateRecoveryCodesMutationResponse,
  RefreshSessionMutationRequest,
  RefreshSessionMutationResponse,
  RequestEmailConfirmationCodeMutationRequest,
  RequestEmailConfirmationCodeMutationResponse,
  RequestPasswordResetMutationRequest,
  RequestPasswordResetMutationResponse,
  RevokeOtherSessionsMutationResponse,
  RevokeSessionMutationResponse,
  RevokeSessionPathParams,
  SignInMutationRequest,
  SignInMutationResponse,
  SignInWithGoogleMutationRequest,
  SignInWithGoogleMutationResponse,
  SignUpMutationRequest,
  SignUpMutationResponse,
  SignUpWithGoogleMutationRequest,
  SignUpWithGoogleMutationResponse,
  StartGoogleAuthenticationFlowMutationResponse,
  SetupTwoFactorMutationResponse,
  TwoFactorStatusQueryResponse,
  CurrentPermissionsQueryResponse,
  VerifyTwoFactorEnrollmentMutationRequest,
  VerifyTwoFactorEnrollmentMutationResponse,
} from "./contracts";
import {
  changePassword,
  checkEmailExistence,
  completePasskeyAuthentication,
  completePasskeyRegistration,
  completePasswordReset,
  completeTwoFactorChallenge,
  createPasskeyAuthenticationOptions,
  createPasskeyRegistrationOptions,
  listPasskeys,
  removePasskey,
  renamePasskey,
  confirmEmail,
  disableTwoFactor,
  getSecurityActivity,
  getTwoFactorStatus,
  getCurrentPermissions,
  listActiveSessions,
  logout,
  linkGoogleAccount,
  regenerateRecoveryCodes,
  refreshSession,
  requestEmailConfirmationCode,
  requestPasswordReset,
  revokeOtherSessions,
  revokeSession,
  signIn,
  signInWithGoogle,
  signUp,
  signUpWithGoogle,
  startGoogleAuthenticationFlow,
  setupTwoFactor,
  verifyTwoFactorEnrollment,
} from "./operations";

export interface AuthenticationClient {
  changePassword(
    request: ChangePasswordMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<ChangePasswordMutationResponse>;
  checkEmailExistence(
    request: CheckEmailExistenceMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<CheckEmailExistenceMutationResponse>;
  signIn(
    request: SignInMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<SignInMutationResponse>;
  signInWithGoogle(
    request: SignInWithGoogleMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<SignInWithGoogleMutationResponse>;
  completeTwoFactorChallenge(
    request: CompleteTwoFactorChallengeMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<CompleteTwoFactorChallengeMutationResponse>;
  getTwoFactorStatus(
    options?: ApiOperationOptions,
  ): Promise<TwoFactorStatusQueryResponse>;
  getCurrentPermissions(
    options?: ApiOperationOptions,
  ): Promise<CurrentPermissionsQueryResponse>;
  setupTwoFactor(
    options?: ApiOperationOptions,
  ): Promise<SetupTwoFactorMutationResponse>;
  verifyTwoFactorEnrollment(
    request: VerifyTwoFactorEnrollmentMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<VerifyTwoFactorEnrollmentMutationResponse>;
  regenerateRecoveryCodes(
    request: RegenerateRecoveryCodesMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<RegenerateRecoveryCodesMutationResponse>;
  disableTwoFactor(
    request: DisableTwoFactorMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<DisableTwoFactorMutationResponse>;
  startGoogleAuthenticationFlow(
    options?: ApiOperationOptions,
  ): Promise<StartGoogleAuthenticationFlowMutationResponse>;
  linkGoogleAccount(
    request: LinkGoogleAccountMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<LinkGoogleAccountMutationResponse>;
  refreshSession(
    request: RefreshSessionMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<RefreshSessionMutationResponse>;
  logout(options?: ApiOperationOptions): Promise<void>;
  signUp(
    request: SignUpMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<SignUpMutationResponse>;
  signUpWithGoogle(
    request: SignUpWithGoogleMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<SignUpWithGoogleMutationResponse>;
  requestPasswordReset(
    request: RequestPasswordResetMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<RequestPasswordResetMutationResponse>;
  completePasswordReset(
    request: CompletePasswordResetMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<CompletePasswordResetMutationResponse>;
  confirmEmail(
    request: ConfirmEmailMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<ConfirmEmailMutationResponse>;
  requestEmailConfirmationCode(
    request: RequestEmailConfirmationCodeMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<RequestEmailConfirmationCodeMutationResponse>;
  listActiveSessions(
    options?: ApiOperationOptions,
  ): Promise<ListActiveSessionsQueryResponse>;
  revokeSession(
    pathParams: RevokeSessionPathParams,
    options?: ApiOperationOptions,
  ): Promise<RevokeSessionMutationResponse>;
  revokeOtherSessions(
    options?: ApiOperationOptions,
  ): Promise<RevokeOtherSessionsMutationResponse>;
  getSecurityActivity(
    query?: GetSecurityActivityQueryParams,
    options?: ApiOperationOptions,
  ): Promise<GetSecurityActivityQueryResponse>;
  createPasskeyRegistrationOptions(
    request: CreatePasskeyRegistrationOptionsMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<CreatePasskeyRegistrationOptionsMutationResponse>;
  completePasskeyRegistration(
    request: CompletePasskeyRegistrationMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<CompletePasskeyRegistrationMutationResponse>;
  createPasskeyAuthenticationOptions(
    options?: ApiOperationOptions,
  ): Promise<CreatePasskeyAuthenticationOptionsMutationResponse>;
  completePasskeyAuthentication(
    request: CompletePasskeyAuthenticationMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<CompletePasskeyAuthenticationMutationResponse>;
  listPasskeys(
    options?: ApiOperationOptions,
  ): Promise<ListPasskeysQueryResponse>;
  renamePasskey(
    pathParams: PasskeyPathParams,
    request: RenamePasskeyMutationRequest,
    options?: ApiOperationOptions,
  ): Promise<RenamePasskeyMutationResponse>;
  removePasskey(
    pathParams: PasskeyPathParams,
    options?: ApiOperationOptions,
  ): Promise<RemovePasskeyMutationResponse>;
}

export function createAuthenticationClient(
  transport: ApiTransport,
): AuthenticationClient {
  return {
    changePassword: (request, options) =>
      changePassword(transport, request, options),
    checkEmailExistence: (request, options) =>
      checkEmailExistence(transport, request, options),
    signIn: (request, options) => signIn(transport, request, options),
    signInWithGoogle: (request, options) =>
      signInWithGoogle(transport, request, options),
    completeTwoFactorChallenge: (request, options) =>
      completeTwoFactorChallenge(transport, request, options),
    getTwoFactorStatus: (options) => getTwoFactorStatus(transport, options),
    getCurrentPermissions: (options) =>
      getCurrentPermissions(transport, options),
    setupTwoFactor: (options) => setupTwoFactor(transport, options),
    verifyTwoFactorEnrollment: (request, options) =>
      verifyTwoFactorEnrollment(transport, request, options),
    regenerateRecoveryCodes: (request, options) =>
      regenerateRecoveryCodes(transport, request, options),
    disableTwoFactor: (request, options) =>
      disableTwoFactor(transport, request, options),
    startGoogleAuthenticationFlow: (options) =>
      startGoogleAuthenticationFlow(transport, options),
    linkGoogleAccount: (request, options) =>
      linkGoogleAccount(transport, request, options),
    refreshSession: (request, options) =>
      refreshSession(transport, request, options),
    logout: (options) => logout(transport, options),
    signUp: (request, options) => signUp(transport, request, options),
    signUpWithGoogle: (request, options) =>
      signUpWithGoogle(transport, request, options),
    requestPasswordReset: (request, options) =>
      requestPasswordReset(transport, request, options),
    completePasswordReset: (request, options) =>
      completePasswordReset(transport, request, options),
    confirmEmail: (request, options) =>
      confirmEmail(transport, request, options),
    requestEmailConfirmationCode: (request, options) =>
      requestEmailConfirmationCode(transport, request, options),
    listActiveSessions: (options) => listActiveSessions(transport, options),
    revokeSession: (pathParams, options) =>
      revokeSession(transport, pathParams, options),
    revokeOtherSessions: (options) => revokeOtherSessions(transport, options),
    getSecurityActivity: (query, options) =>
      getSecurityActivity(transport, query, options),
    createPasskeyRegistrationOptions: (request, options) =>
      createPasskeyRegistrationOptions(transport, request, options),
    completePasskeyRegistration: (request, options) =>
      completePasskeyRegistration(transport, request, options),
    createPasskeyAuthenticationOptions: (options) =>
      createPasskeyAuthenticationOptions(transport, options),
    completePasskeyAuthentication: (request, options) =>
      completePasskeyAuthentication(transport, request, options),
    listPasskeys: (options) => listPasskeys(transport, options),
    renamePasskey: (pathParams, request, options) =>
      renamePasskey(transport, pathParams, request, options),
    removePasskey: (pathParams, options) =>
      removePasskey(transport, pathParams, options),
  };
}

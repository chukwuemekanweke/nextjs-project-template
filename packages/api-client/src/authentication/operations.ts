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
  LogoutMutationResponse,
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
import { authenticationOperations } from "./contracts";
import type {
  ApiOperationOptions,
  ApiResponseMetadata,
  ApiTransport,
} from "../client";
import { parseCurrentPermissionsResponse } from "./current-permissions";

export const changePassword = (
  client: ApiTransport,
  request: ChangePasswordMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<ChangePasswordMutationResponse>({
    ...authenticationOperations.changePassword,
    ...options,
    body: request,
  });

export const checkEmailExistence = (
  client: ApiTransport,
  request: CheckEmailExistenceMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<CheckEmailExistenceMutationResponse>({
    ...authenticationOperations.checkEmailExistence,
    ...options,
    body: request,
  });

export const signIn = (
  client: ApiTransport,
  request: SignInMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<SignInMutationResponse>({
    ...authenticationOperations.signIn,
    ...options,
    body: request,
  });

export const signInWithGoogle = (
  client: ApiTransport,
  request: SignInWithGoogleMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<SignInWithGoogleMutationResponse>({
    ...authenticationOperations.signInWithGoogle,
    ...options,
    body: request,
  });

export const completeTwoFactorChallenge = (
  client: ApiTransport,
  request: CompleteTwoFactorChallengeMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<CompleteTwoFactorChallengeMutationResponse>({
    ...authenticationOperations.completeTwoFactorChallenge,
    ...options,
    body: request,
  });

export const getTwoFactorStatus = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<TwoFactorStatusQueryResponse>({
    ...authenticationOperations.getTwoFactorStatus,
    ...options,
  });

/** Validated at runtime: see `parseCurrentPermissionsResponse`. */
export const getCurrentPermissions = async (
  client: ApiTransport,
  options?: ApiOperationOptions,
): Promise<CurrentPermissionsQueryResponse> => {
  let response: ApiResponseMetadata | undefined;
  const payload = await client.request<unknown>({
    ...authenticationOperations.getCurrentPermissions,
    ...options,
    onResponse: (metadata) => {
      response = metadata;
      options?.onResponse?.(metadata);
    },
  });
  return parseCurrentPermissionsResponse(payload, response);
};

export const setupTwoFactor = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<SetupTwoFactorMutationResponse>({
    ...authenticationOperations.setupTwoFactor,
    ...options,
  });

export const verifyTwoFactorEnrollment = (
  client: ApiTransport,
  request: VerifyTwoFactorEnrollmentMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<VerifyTwoFactorEnrollmentMutationResponse>({
    ...authenticationOperations.verifyTwoFactorEnrollment,
    ...options,
    body: request,
  });

export const regenerateRecoveryCodes = (
  client: ApiTransport,
  request: RegenerateRecoveryCodesMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<RegenerateRecoveryCodesMutationResponse>({
    ...authenticationOperations.regenerateRecoveryCodes,
    ...options,
    body: request,
  });

export const disableTwoFactor = (
  client: ApiTransport,
  request: DisableTwoFactorMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<DisableTwoFactorMutationResponse>({
    ...authenticationOperations.disableTwoFactor,
    ...options,
    body: request,
  });

export const startGoogleAuthenticationFlow = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<StartGoogleAuthenticationFlowMutationResponse>({
    ...authenticationOperations.startGoogleAuthenticationFlow,
    ...options,
  });

export const linkGoogleAccount = (
  client: ApiTransport,
  request: LinkGoogleAccountMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<LinkGoogleAccountMutationResponse>({
    ...authenticationOperations.linkGoogleAccount,
    ...options,
    body: request,
  });

export const refreshSession = (
  client: ApiTransport,
  request: RefreshSessionMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<RefreshSessionMutationResponse>({
    ...authenticationOperations.refreshSession,
    ...options,
    body: request,
  });

export const logout = (client: ApiTransport, options?: ApiOperationOptions) =>
  client.request<LogoutMutationResponse>({
    ...authenticationOperations.logout,
    ...options,
  });

export const signUp = (
  client: ApiTransport,
  request: SignUpMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<SignUpMutationResponse>({
    ...authenticationOperations.signUp,
    ...options,
    body: request,
  });

export const signUpWithGoogle = (
  client: ApiTransport,
  request: SignUpWithGoogleMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<SignUpWithGoogleMutationResponse>({
    ...authenticationOperations.signUpWithGoogle,
    ...options,
    body: request,
  });

export const requestPasswordReset = (
  client: ApiTransport,
  request: RequestPasswordResetMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<RequestPasswordResetMutationResponse>({
    ...authenticationOperations.requestPasswordReset,
    ...options,
    body: request,
  });

export const completePasswordReset = (
  client: ApiTransport,
  request: CompletePasswordResetMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<CompletePasswordResetMutationResponse>({
    ...authenticationOperations.completePasswordReset,
    ...options,
    body: request,
  });

export const confirmEmail = (
  client: ApiTransport,
  request: ConfirmEmailMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<ConfirmEmailMutationResponse>({
    ...authenticationOperations.confirmEmail,
    ...options,
    body: request,
  });

export const requestEmailConfirmationCode = (
  client: ApiTransport,
  request: RequestEmailConfirmationCodeMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<RequestEmailConfirmationCodeMutationResponse>({
    ...authenticationOperations.requestEmailConfirmationCode,
    ...options,
    body: request,
  });

export const listActiveSessions = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<ListActiveSessionsQueryResponse>({
    ...authenticationOperations.listActiveSessions,
    ...options,
  });

export const revokeSession = (
  client: ApiTransport,
  pathParams: RevokeSessionPathParams,
  options?: ApiOperationOptions,
) =>
  client.request<RevokeSessionMutationResponse>({
    ...authenticationOperations.revokeSession,
    ...options,
    pathParams,
  });

export const revokeOtherSessions = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<RevokeOtherSessionsMutationResponse>({
    ...authenticationOperations.revokeOtherSessions,
    ...options,
  });

export const getSecurityActivity = (
  client: ApiTransport,
  query: GetSecurityActivityQueryParams = {},
  options?: ApiOperationOptions,
) =>
  client.request<GetSecurityActivityQueryResponse>({
    ...authenticationOperations.getSecurityActivity,
    ...options,
    query,
  });

export const createPasskeyRegistrationOptions = (
  client: ApiTransport,
  request: CreatePasskeyRegistrationOptionsMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<CreatePasskeyRegistrationOptionsMutationResponse>({
    ...authenticationOperations.createPasskeyRegistrationOptions,
    ...options,
    body: request,
  });

export const completePasskeyRegistration = (
  client: ApiTransport,
  request: CompletePasskeyRegistrationMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<CompletePasskeyRegistrationMutationResponse>({
    ...authenticationOperations.completePasskeyRegistration,
    ...options,
    body: request,
  });

export const createPasskeyAuthenticationOptions = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<CreatePasskeyAuthenticationOptionsMutationResponse>({
    ...authenticationOperations.createPasskeyAuthenticationOptions,
    ...options,
  });

export const completePasskeyAuthentication = (
  client: ApiTransport,
  request: CompletePasskeyAuthenticationMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<CompletePasskeyAuthenticationMutationResponse>({
    ...authenticationOperations.completePasskeyAuthentication,
    ...options,
    body: request,
  });

export const listPasskeys = (
  client: ApiTransport,
  options?: ApiOperationOptions,
) =>
  client.request<ListPasskeysQueryResponse>({
    ...authenticationOperations.listPasskeys,
    ...options,
  });

export const renamePasskey = (
  client: ApiTransport,
  pathParams: PasskeyPathParams,
  request: RenamePasskeyMutationRequest,
  options?: ApiOperationOptions,
) =>
  client.request<RenamePasskeyMutationResponse>({
    ...authenticationOperations.renamePasskey,
    ...options,
    body: request,
    pathParams,
  });

export const removePasskey = (
  client: ApiTransport,
  pathParams: PasskeyPathParams,
  options?: ApiOperationOptions,
) =>
  client.request<RemovePasskeyMutationResponse>({
    ...authenticationOperations.removePasskey,
    ...options,
    pathParams,
  });

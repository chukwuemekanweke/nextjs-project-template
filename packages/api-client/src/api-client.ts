import {
  createAuthenticationClient,
  type AuthenticationClient,
} from "./authentication";
import {
  createAdminAuditLogsClient,
  type AdminAuditLogsClient,
} from "./admin-audit-logs";
import {
  createAdminActiveUserAnalyticsClient,
  type AdminActiveUserAnalyticsClient,
} from "./admin-active-user-analytics";
import {
  createAdminRegistrationAnalyticsClient,
  type AdminRegistrationAnalyticsClient,
} from "./admin-registration-analytics";
import {
  createAdminFinancialDocumentsClient,
  type AdminFinancialDocumentsClient,
} from "./admin-financial-documents";
import { createAdminKycClient, type AdminKycClient } from "./admin-kyc";
import { createAdminUsersClient, type AdminUsersClient } from "./admin-users";
import {
  createAdminPaymentsClient,
  type AdminPaymentsClient,
} from "./admin-payments";
import {
  createAdminPaymentAnalyticsClient,
  type AdminPaymentAnalyticsClient,
} from "./admin-payment-analytics";
import {
  createAdminSubscriptionAnalyticsClient,
  type AdminSubscriptionAnalyticsClient,
} from "./admin-subscription-analytics";
import {
  createAdminSubscriptionPlansClient,
  type AdminSubscriptionPlansClient,
} from "./admin-subscription-plans";
import {
  createAdminSubscriptionsClient,
  type AdminSubscriptionsClient,
} from "./admin-subscriptions";
import {
  createAdminTenantsClient,
  type AdminTenantsClient,
} from "./admin-tenants";
import { createFetchApiTransport } from "./transport/fetch-api-transport";
import {
  createFinancialDocumentsClient,
  type FinancialDocumentsClient,
} from "./financial-documents";
import { createExportsClient, type ExportsClient } from "./exports";
import type { ApiClientConfiguration, ApiTransport } from "./client/types";
import { createKycClient, type KycClient } from "./kyc";
import { createPaymentsClient, type PaymentsClient } from "./payments";
import { createProfilesClient, type ProfilesClient } from "./profiles";
import { createProvidersClient, type ProvidersClient } from "./providers";
import {
  createSubscriptionsClient,
  type SubscriptionsClient,
} from "./subscriptions";
import {
  createReferenceDataClient,
  type ReferenceDataClient,
} from "./reference-data";

export interface ApiClient extends ApiTransport {
  readonly adminAuditLogs: AdminAuditLogsClient;
  readonly adminFinancialDocuments: AdminFinancialDocumentsClient;
  readonly adminPayments: AdminPaymentsClient;
  readonly adminSubscriptions: AdminSubscriptionsClient;
  readonly adminSubscriptionPlans: AdminSubscriptionPlansClient;
  readonly adminTenants: AdminTenantsClient;
  readonly adminPaymentAnalytics: AdminPaymentAnalyticsClient;
  readonly adminSubscriptionAnalytics: AdminSubscriptionAnalyticsClient;
  readonly adminActiveUserAnalytics: AdminActiveUserAnalyticsClient;
  readonly adminRegistrationAnalytics: AdminRegistrationAnalyticsClient;
  readonly adminKyc: AdminKycClient;
  readonly adminUsers: AdminUsersClient;
  readonly authentication: AuthenticationClient;
  readonly financialDocuments: FinancialDocumentsClient;
  readonly exports: ExportsClient;
  readonly kyc: KycClient;
  readonly payments: PaymentsClient;
  readonly profiles: ProfilesClient;
  readonly providers: ProvidersClient;
  readonly referenceData: ReferenceDataClient;
  readonly subscriptions: SubscriptionsClient;
  readonly transport: ApiTransport;
}

export type ApiClientOptions = ApiClientConfiguration;

export function createApiClient(options: ApiClientOptions): ApiClient {
  return createApiClientWithTransport(createFetchApiTransport(options));
}

export function createApiClientWithTransport(
  transport: ApiTransport,
): ApiClient {
  return Object.assign(transport, {
    adminAuditLogs: createAdminAuditLogsClient(transport),
    adminFinancialDocuments: createAdminFinancialDocumentsClient(transport),
    adminPayments: createAdminPaymentsClient(transport),
    adminSubscriptions: createAdminSubscriptionsClient(transport),
    adminSubscriptionPlans: createAdminSubscriptionPlansClient(transport),
    adminTenants: createAdminTenantsClient(transport),
    adminPaymentAnalytics: createAdminPaymentAnalyticsClient(transport),
    adminSubscriptionAnalytics:
      createAdminSubscriptionAnalyticsClient(transport),
    adminActiveUserAnalytics: createAdminActiveUserAnalyticsClient(transport),
    adminRegistrationAnalytics:
      createAdminRegistrationAnalyticsClient(transport),
    adminKyc: createAdminKycClient(transport),
    adminUsers: createAdminUsersClient(transport),
    authentication: createAuthenticationClient(transport),
    financialDocuments: createFinancialDocumentsClient(transport),
    exports: createExportsClient(transport),
    kyc: createKycClient(transport),
    payments: createPaymentsClient(transport),
    profiles: createProfilesClient(transport),
    providers: createProvidersClient(transport),
    referenceData: createReferenceDataClient(transport),
    subscriptions: createSubscriptionsClient(transport),
    transport,
  });
}

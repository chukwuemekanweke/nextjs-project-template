export type AdminKycSummaryQuery = { tenantId?: string; providerKey?: string };
export type AdminKycListQuery = AdminKycSummaryQuery & {
  stakeholderId?: string;
  status?: string;
  providerStatus?: string;
  providerReference?: string;
  search?: string;
  startedFromUtc?: string;
  startedToUtc?: string;
  cursor?: string;
  limit?: number;
};
export type AdminKycPathParams = { verificationId: string };

export type AdminKycSummary = {
  pendingCount: number;
  inProgressCount: number;
  rejectedLastSevenDaysCount: number;
  asOfUtc: string;
  rejectedFromUtc: string;
};
export type AdminKycListItem = {
  verificationId: string;
  tenantId: string;
  stakeholderId: string;
  stakeholderDisplayName: string;
  providerKey: string;
  status: string;
  latestProviderStatus: string | null;
  providerVerificationReference: string | null;
  startedAtUtc: string;
  submittedAtUtc: string | null;
  completedAtUtc: string | null;
  lastReconciledAtUtc: string | null;
};
export type AdminKycListPage = {
  items: AdminKycListItem[];
  nextCursor: string | null;
};
export type AdminKycCallback = {
  requestId: string;
  eventType: string;
  providerStatus: string;
  verified: boolean | null;
  processingOutcome: string;
  receivedAtUtc: string;
  processedAtUtc: string | null;
};
export type AdminKycDetail = {
  verification: {
    verificationId: string;
    tenantId: string;
    stakeholderId: string;
    providerKey: string;
    status: string;
    lastProviderTransition: string;
    startedAtUtc: string;
    submittedAtUtc: string | null;
    completedAtUtc: string | null;
    lastReconciledAtUtc: string | null;
  };
  stakeholder: {
    stakeholderId: string;
    displayName: string;
    isVerified: boolean;
  };
  provider: {
    providerKey: string;
    providerApplicantReference: string | null;
    providerVerificationReference: string | null;
    providerSessionReference: string | null;
    latestProviderStatus: string | null;
    latestProviderStatusObservedAtUtc: string | null;
  };
  callbackHistory: AdminKycCallback[];
};

export const adminKycOperations = {
  list: { method: "GET", path: "/api/v1/admin/kyc" },
  summary: { method: "GET", path: "/api/v1/admin/kyc/summary" },
  detail: { method: "GET", path: "/api/v1/admin/kyc/{verificationId}" },
} as const;

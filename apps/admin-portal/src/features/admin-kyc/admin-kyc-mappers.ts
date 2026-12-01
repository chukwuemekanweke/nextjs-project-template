import type {
  AdminKycDetail,
  AdminKycListItem as Dto,
} from "@template/api-client/admin-kyc";
import {
  parseAdminKycStatus,
  type AdminKycDetailRecord,
  type AdminKycListItem,
} from "./kyc-model";
export const mapAdminKycListItem = (item: Dto): AdminKycListItem => ({
  completedAt: item.completedAtUtc ?? undefined,
  id: item.verificationId,
  provider: item.providerKey,
  providerReference: item.providerVerificationReference ?? undefined,
  startedAt: item.startedAtUtc,
  status: parseAdminKycStatus(item.status),
  submittedAt: item.submittedAtUtc ?? undefined,
  user: { displayName: item.stakeholderDisplayName, id: item.stakeholderId },
});
export const mapAdminKycDetail = (
  detail: AdminKycDetail,
): AdminKycDetailRecord => ({
  attempts: {
    reason:
      "The backend does not publish previous attempts for this verification.",
    state: "unavailable",
  },
  history: {
    data: detail.callbackHistory.map((event) => ({
      detail: `${event.providerStatus} · ${event.processingOutcome}`,
      id: event.requestId,
      label: event.eventType,
      occurredAt: event.receivedAtUtc,
    })),
    state: "ready",
  },
  verification: {
    applicantId: detail.provider.providerApplicantReference ?? undefined,
    completedAt: detail.verification.completedAtUtc ?? undefined,
    id: detail.verification.verificationId,
    provider: detail.provider.providerKey,
    providerReference:
      detail.provider.providerVerificationReference ?? undefined,
    providerStatus: detail.provider.latestProviderStatus ?? undefined,
    startedAt: detail.verification.startedAtUtc,
    status: parseAdminKycStatus(detail.verification.status),
    submittedAt: detail.verification.submittedAtUtc ?? undefined,
    user: {
      displayName: detail.stakeholder.displayName,
      id: detail.stakeholder.stakeholderId,
    },
  },
});

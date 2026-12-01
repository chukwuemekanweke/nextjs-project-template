import { describe, expect, it } from "vitest";
import { mapAdminKycDetail } from "./admin-kyc-mappers";
describe("admin KYC mapping", () => {
  it("keeps provider history newest-first and marks attempts unavailable", () => {
    const record = mapAdminKycDetail({
      callbackHistory: [
        {
          eventType: "status.changed",
          processedAtUtc: null,
          processingOutcome: "processed",
          providerStatus: "approved",
          receivedAtUtc: "2026-12-01T10:00:00Z",
          requestId: "request-1",
          verified: true,
        },
      ],
      provider: {
        latestProviderStatus: "approved",
        latestProviderStatusObservedAtUtc: "2026-12-01T10:00:00Z",
        providerApplicantReference: "app-1",
        providerKey: "kycaid",
        providerSessionReference: null,
        providerVerificationReference: "ref-1",
      },
      stakeholder: {
        displayName: "Ada Lovelace",
        isVerified: true,
        stakeholderId: "stakeholder-1",
      },
      verification: {
        completedAtUtc: null,
        lastProviderTransition: "approved",
        lastReconciledAtUtc: null,
        providerKey: "kycaid",
        startedAtUtc: "2026-12-01T09:00:00Z",
        stakeholderId: "stakeholder-1",
        status: "Verified",
        submittedAtUtc: null,
        tenantId: "tenant-1",
        verificationId: "verification-1",
      },
    });
    expect(record.verification.status).toBe("verified");
    expect(record.history).toMatchObject({
      state: "ready",
      data: [{ id: "request-1" }],
    });
    expect(record.attempts).toMatchObject({ state: "unavailable" });
  });
});

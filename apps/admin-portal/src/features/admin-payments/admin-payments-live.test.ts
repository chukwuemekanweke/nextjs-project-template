import type { AdminPaymentDetailResponse } from "@template/api-client/admin-payments";
import { describe, expect, it } from "vitest";
import { mapAdminPaymentDetail } from "./admin-payments-mappers";
import {
  resolvePaymentUtcRange,
  safePaymentsReturnTo,
} from "./admin-payments-live";
import { DEFAULT_PAYMENT_FILTERS } from "./payments-model";

describe("admin payment live helpers", () => {
  it("resolves UTC preset and inclusive custom boundaries without local drift", () => {
    expect(
      resolvePaymentUtcRange(
        DEFAULT_PAYMENT_FILTERS,
        new Date("2026-11-30T23:30:00-05:00"),
      ),
    ).toEqual({ end: "2026-12-01", start: "2026-11-02" });
    expect(
      resolvePaymentUtcRange({
        ...DEFAULT_PAYMENT_FILTERS,
        from: "2024-02-29",
        range: "custom",
        to: "2024-03-01",
      }),
    ).toEqual({ end: "2024-03-01", start: "2024-02-29" });
  });

  it("accepts only an internal payments-list return target", () => {
    expect(
      safePaymentsReturnTo(
        "/payments?status=Failed&providerId=01900000-0000-7000-8000-000000000001",
      ),
    ).toContain("/payments?status=Failed");
    expect(safePaymentsReturnTo("https://evil.example/payments")).toBe(
      "/payments",
    );
    expect(safePaymentsReturnTo("/users")).toBe("/payments");
  });

  it("keeps fulfillment independent and exposes only safe webhook summaries", () => {
    const wire = {
      amount: "90071992547409930.25",
      amountPaid: null,
      completedAtUtc: "2026-11-30T10:01:00Z",
      createdAtUtc: "2026-11-30T10:00:00Z",
      currencyCode: "NGN",
      currencyId: "currency-id",
      currentStatus: {
        reason: null,
        status: "Succeeded",
        updatedAtUtc: "2026-11-30T10:02:00Z",
      },
      expiresAtUtc: null,
      failedAtUtc: null,
      failureReason: null,
      fulfillment: {
        fulfilledAtUtc: null,
        reason: "blocked_code",
        referenceId: null,
        status: "Blocked",
        type: "SubscriptionPurchase",
      },
      initiatedByUserId: "user-id",
      lastStatusCheckAtUtc: null,
      merchantReference: "merchant-ref",
      paymentIntent: "Subscription",
      paymentMethodType: "PaymentLink",
      paymentProviderId: "provider-id",
      paymentProviderKey: "provider",
      paymentProviderName: "Provider",
      paymentStatus: "Succeeded",
      providerReference: null,
      reconciliation: { lastStatusCheckAtUtc: null },
      stakeholderDisplayName: null,
      stakeholderId: "stakeholder-id",
      statusChangeReason: null,
      tenantId: "tenant-id",
      transactionId: "transaction-id",
      updatedAtUtc: "2026-11-30T10:02:00Z",
      webhooks: [],
    } satisfies AdminPaymentDetailResponse;
    const mapped = mapAdminPaymentDetail(wire);
    // Passed through unchanged: never parsed, rounded or rescaled.
    expect(mapped.amount).toBe("90071992547409930.25");
    expect(mapped.fulfillment).toEqual({
      atUtc: null,
      reason: "blocked_code",
      status: "blocked",
    });
    expect(mapped.paymentStatus).toBe("Succeeded");
    expect(mapped.providerEvents).toEqual([]);
    expect(mapped.statusHistory).toBeNull();
  });
});

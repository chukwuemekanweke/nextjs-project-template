import { ApiError } from "@template/api-client";
import type {
  AdminSubscriptionDetailResponse,
  AdminSubscriptionSummary,
} from "@template/api-client/admin-subscriptions";
import { describe, expect, it } from "vitest";
import {
  mapSubscriptionDetail,
  mapSubscriptionRow,
  subscriptionDetailState,
  subscriptionsListQuery,
  subscriptionsListState,
} from "./subscriptions-mappers";

const NGN = "11111111-1111-4111-8111-111111111111";
const ID = "0b6f7f2c-8a8f-4b5e-9d1c-6c1e0f2a3b4c";

const summary = (
  overrides: Partial<AdminSubscriptionSummary> = {},
): AdminSubscriptionSummary => ({
  autoRenew: true,
  billingAccountDisplayName: "Ada Lovelace",
  billingAccountId: "ba-1",
  billingAccountOwnerType: "Stakeholder",
  cancelAtPeriodEnd: false,
  createdAtUtc: "2026-10-01T09:00:00Z",
  currentPeriodEndUtc: "2026-12-01T00:00:00Z",
  currentPeriodStartUtc: "2026-11-01T00:00:00Z",
  entitlementStartUtc: "2026-10-01T09:00:00Z",
  nextBillingAtUtc: "2026-12-01T00:00:00Z",
  origin: "Purchase",
  planCode: "PRO",
  planId: "plan-1",
  planName: "Pro",
  stakeholderId: "stk-1",
  status: "Active",
  subscriptionId: ID,
  tenantId: "tenant-1",
  tenantName: "Acme",
  ...overrides,
});

const detail = (
  overrides: Partial<AdminSubscriptionDetailResponse> = {},
): AdminSubscriptionDetailResponse => ({
  allocations: [],
  historyLimit: 50,
  payments: [
    {
      amount: 2500.5,
      createdAtUtc: "2026-11-01T00:00:00Z",
      currencyCode: "NGN",
      currencyId: NGN,
      merchantReference: "REN-2",
      paymentStatus: "Succeeded",
      paymentTransactionId: "pay-2",
      renewalId: "ren-1",
    },
    {
      amount: 2500.5,
      createdAtUtc: "2026-10-01T09:00:00Z",
      currencyCode: "NGN",
      currencyId: NGN,
      merchantReference: "PUR-1",
      paymentStatus: "Succeeded",
      paymentTransactionId: "pay-1",
    },
  ],
  periods: [
    {
      activationSource: "PaidRenewal",
      billingInterval: "Monthly",
      currencyId: NGN,
      nominalPrice: 2500.5,
      operationId: "op-2",
      periodEndUtc: "2026-12-01T00:00:00Z",
      periodId: "per-2",
      periodStartUtc: "2026-11-01T00:00:00Z",
      planCode: "PRO",
    },
  ],
  plan: {
    code: "PRO",
    createdAtUtc: "2026-01-01T00:00:00Z",
    currencyCode: "NGN",
    currencyId: NGN,
    id: "plan-1",
    isActive: true,
    name: "Pro",
    prices: [{ billingInterval: "Monthly", price: 2500.5 }],
  },
  purchase: {
    createdAtUtc: "2026-10-01T09:00:00Z",
    expectedAmount: 2500.5,
    expectedCurrencyId: NGN,
    fulfilledAtUtc: "2026-10-01T09:01:00Z",
    initiatedByStakeholderId: "stk-1",
    paymentTransactionId: "pay-1",
    purchaseId: "pur-1",
  },
  renewals: [],
  stakeholder: {
    firstName: "Ada",
    lastName: "Lovelace",
    stakeholderId: "stk-1",
  },
  statusHistory: [
    {
      actorId: null,
      historyId: "h-1",
      newStatus: "Active",
      occurredAtUtc: "2026-10-01T09:01:00Z",
      operationId: "op-1",
      previousStatus: "Pending",
      reason: "PurchaseFulfilled",
    },
  ],
  subscription: summary(),
  ...overrides,
});

describe("subscription mapping", () => {
  it("sends only supported filters to the backend", () => {
    expect(
      subscriptionsListQuery({
        ownerType: "Tenant",
        plan: "",
        renewal: "off",
        status: "Active",
      }),
    ).toEqual({
      autoRenew: false,
      billingAccountOwnerType: "Tenant",
      limit: 20,
      planId: undefined,
      status: "Active",
    });
  });

  it("keeps owner and tenant exactly as returned", () => {
    expect(
      mapSubscriptionRow(
        summary({ billingAccountOwnerType: "Tenant", stakeholderId: null }),
      ),
    ).toMatchObject({
      billingAccountId: "ba-1",
      ownerDisplayName: "Ada Lovelace",
      ownerId: null,
      ownerType: "Tenant",
      tenantName: "Acme",
    });
  });

  it("maps the latest period, payment kinds and links without inventing totals", () => {
    const record = mapSubscriptionDetail(detail());
    expect(record).toMatchObject({
      billingInterval: "Monthly",
      currencyCode: "NGN",
      fulfillmentStatus: "Fulfilled",
      lifetimePaid: null,
      planPrice: 2500.5,
      savedPaymentMethod: null,
      source: { kind: "purchase", providerName: null },
      tenantId: "tenant-1",
    });
    expect(
      record.payments?.map((payment) => [payment.kind, payment.href]),
    ).toEqual([
      ["Renewal", "/payments/pay-2"],
      ["Purchase", "/payments/pay-1"],
    ]);
    expect(record.statusHistory?.[0]).toMatchObject({
      label: "Activated — Purchase fulfilled",
      source: "System",
    });
    expect(record.historyLimitReached).toBeNull();
  });

  it("never shows a complimentary allocation's nominal price as a charge", () => {
    const record = mapSubscriptionDetail(
      detail({
        purchase: null,
        subscription: summary({
          allocationSource: "Promotion",
          origin: "Allocation",
        }),
      }),
    );
    expect(record.planPrice).toBeNull();
    expect(record.fulfillmentStatus).toBeNull();
    expect(record.source).toEqual({
      allocationSource: "Promotion",
      kind: "allocation",
    });
  });

  it("offers a fulfillment retry only for a blocked purchase", () => {
    const record = mapSubscriptionDetail(
      detail({
        purchase: {
          createdAtUtc: "2026-10-01T09:00:00Z",
          expectedAmount: 2500.5,
          expectedCurrencyId: NGN,
          fulfillmentBlockedAtUtc: "2026-10-01T09:02:00Z",
          fulfillmentBlockedReason: "Plan inactive",
          initiatedByStakeholderId: "stk-1",
          paymentTransactionId: "pay-1",
          purchaseId: "pur-1",
        },
        subscription: summary({ status: "Pending" }),
      }),
    );
    expect(record.fulfillmentStatus).toBe("Blocked");
    expect(record.fulfillmentBlockedReason).toBe("Plan inactive");
  });

  it("reports read failures distinctly and never falls back to samples", () => {
    expect(
      subscriptionsListState({
        error: new ApiError({
          kind: "forbidden",
          safeMessage: "Forbidden",
          status: 403,
        }),
        hasData: false,
        isPending: false,
        rows: [],
      }),
    ).toEqual({ permission: "subscriptions.read", state: "forbidden" });
    expect(
      subscriptionDetailState(
        {
          error: new ApiError({
            kind: "not-found",
            safeMessage: "Missing",
            status: 404,
          }),
          isPending: false,
        },
        true,
      ),
    ).toEqual({ state: "notFound" });
    expect(
      subscriptionDetailState({ error: null, isPending: true }, false),
    ).toEqual({ state: "notFound" });
  });
});

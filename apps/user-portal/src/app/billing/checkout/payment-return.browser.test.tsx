import type { GetSubscriptionPurchaseStatusQueryResponse } from "@template/api-client/subscriptions";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  status: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));
vi.mock("@template/api-react/subscriptions", () => ({
  useSubscriptionPlans: () => ({ data: [] }),
  useSubscriptionPurchaseStatus: () => mocks.status(),
}));
vi.mock("@/lib/use-checkout-attempt", () => ({
  useRememberedCheckoutAttempt: () => null,
}));

import { PaymentReturn } from "./payment-return";

const PURCHASE_ID = "019a0000-0000-7000-8000-000000000002";

function purchaseStatus(
  overrides: Partial<GetSubscriptionPurchaseStatusQueryResponse>,
): GetSubscriptionPurchaseStatusQueryResponse {
  return {
    amount: 750000,
    currencyCode: "NGN",
    currentPeriodEndUtc: null,
    fulfilledAtUtc: null,
    fulfillmentBlockedAtUtc: null,
    fulfillmentBlockedReason: null,
    fulfillmentStatus: "Fulfilled",
    isTerminal: true,
    merchantReference: "pay_1",
    paymentCompletedAtUtc: "2026-11-23T12:05:00Z",
    paymentExpiresAtUtc: null,
    paymentMethodType: "PaymentLink",
    paymentProviderName: "Bachs",
    paymentStatus: "Succeeded",
    purchaseId: PURCHASE_ID,
    shouldContinuePolling: false,
    status: "SubscriptionActive",
    subscriptionId: "subscription-1",
    subscriptionStatus: "Active",
    ...overrides,
  };
}

function queryState(data: GetSubscriptionPurchaseStatusQueryResponse) {
  return {
    data,
    isError: false,
    isFetching: false,
    isPending: false,
    pollingExhausted: false,
    refetch: vi.fn(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.status.mockReturnValue(queryState(purchaseStatus({})));
});

describe("PaymentReturn canonical navigation", () => {
  it("moves a cancelled return to authoritative success and preserves only purchaseId", async () => {
    await render(
      <PaymentReturn
        hint="cancelled"
        purchase={{ kind: "valid", purchaseId: PURCHASE_ID }}
        supportEmail="support@example.test"
      />,
    );

    await expect.poll(() => mocks.replace.mock.calls.length).toBe(1);
    expect(mocks.replace).toHaveBeenCalledWith(
      `/billing/checkout/success?purchaseId=${PURCHASE_ID}`,
    );
  });

  it("moves a success return to authoritative cancellation with the same purchase", async () => {
    mocks.status.mockReturnValue(
      queryState(
        purchaseStatus({
          fulfillmentStatus: "Pending",
          paymentCompletedAtUtc: null,
          paymentStatus: "Cancelled",
          status: "PaymentCancelled",
          subscriptionStatus: "Pending",
        }),
      ),
    );
    await render(
      <PaymentReturn
        hint="success"
        purchase={{ kind: "valid", purchaseId: PURCHASE_ID }}
        supportEmail="support@example.test"
      />,
    );

    await expect.poll(() => mocks.replace.mock.calls.length).toBe(1);
    expect(mocks.replace).toHaveBeenCalledWith(
      `/billing/checkout/cancelled?purchaseId=${PURCHASE_ID}`,
    );
  });

  it("does not redirect when the route already matches the backend outcome", async () => {
    await render(
      <PaymentReturn
        hint="success"
        purchase={{ kind: "valid", purchaseId: PURCHASE_ID }}
        supportEmail="support@example.test"
      />,
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});

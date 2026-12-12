import { ApiError } from "@template/api-client";
import type { GetSubscriptionPurchaseStatusQueryResponse } from "@template/api-client/subscriptions";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

const mocks = vi.hoisted(() => ({
  remembered: vi.fn(),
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
  useRememberedCheckoutAttempt: () => mocks.remembered(),
}));

import { CHECKOUT_ATTEMPT_STORAGE_KEY } from "@/lib/checkout-attempt";
import { PaymentReturn } from "./payment-return";

const PURCHASE_ID = "019a0000-0000-7000-8000-000000000002";
const OTHER_PURCHASE_ID = "019a0000-0000-7000-8000-000000000003";
const attempt = {
  autoRenew: true,
  billingAccountOwnerType: "Stakeholder" as const,
  billingInterval: "Monthly",
  createdAtUtc: new Date().toISOString(),
  idempotencyKey: "4d3c3a2e-6f9b-4f43-9a55-0c5b3f6f1a10",
  paymentProviderId: "provider-link",
  planId: "019a0000-0000-7000-8000-000000000001",
  purchaseId: PURCHASE_ID,
};

function purchaseStatus(
  overrides: Partial<GetSubscriptionPurchaseStatusQueryResponse>,
): GetSubscriptionPurchaseStatusQueryResponse {
  return {
    amount: 7500,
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
    invoiceId: null,
    invoiceNumber: null,
    receiptId: null,
    receiptNumber: null,
    ...overrides,
  };
}

function queryState(
  data: GetSubscriptionPurchaseStatusQueryResponse,
  overrides: Record<string, unknown> = {},
) {
  return {
    data,
    isError: false,
    isFetching: false,
    isPending: false,
    pollingExhausted: false,
    refetch: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.remembered.mockReturnValue(null);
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

  it("normalizes a matching route when the purchase came from storage", async () => {
    mocks.remembered.mockReturnValue(attempt);
    localStorage.setItem(CHECKOUT_ATTEMPT_STORAGE_KEY, JSON.stringify(attempt));
    await render(
      <PaymentReturn
        hint="success"
        purchase={{ kind: "absent" }}
        supportEmail="support@example.test"
      />,
    );

    await expect.poll(() => mocks.replace.mock.calls.length).toBe(1);
    expect(mocks.replace).toHaveBeenCalledWith(
      `/billing/checkout/success?purchaseId=${PURCHASE_ID}`,
    );
  });
});

describe("PaymentReturn checkout-attempt effects", () => {
  it("settles only the matching stored attempt after an authoritative terminal result", async () => {
    localStorage.setItem(CHECKOUT_ATTEMPT_STORAGE_KEY, JSON.stringify(attempt));
    await render(
      <PaymentReturn
        hint="success"
        purchase={{ kind: "valid", purchaseId: PURCHASE_ID }}
        supportEmail="support@example.test"
      />,
    );

    await expect
      .poll(
        () =>
          JSON.parse(localStorage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY) ?? "{}")
            .settledAtUtc,
      )
      .toBeTruthy();
  });

  it("does not alter an unrelated stored attempt", async () => {
    localStorage.setItem(CHECKOUT_ATTEMPT_STORAGE_KEY, JSON.stringify(attempt));
    await render(
      <PaymentReturn
        hint="success"
        purchase={{ kind: "valid", purchaseId: OTHER_PURCHASE_ID }}
        supportEmail="support@example.test"
      />,
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(localStorage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY)).toBe(
      JSON.stringify(attempt),
    );
  });

  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
  ] as const)(
    "does not settle or navigate from cached terminal data after %s",
    async (status, kind) => {
      localStorage.setItem(
        CHECKOUT_ATTEMPT_STORAGE_KEY,
        JSON.stringify(attempt),
      );
      mocks.status.mockReturnValue(
        queryState(purchaseStatus({}), {
          error: new ApiError({ kind, safeMessage: "x", status }),
          isError: true,
        }),
      );
      await render(
        <PaymentReturn
          hint="cancelled"
          purchase={{ kind: "valid", purchaseId: PURCHASE_ID }}
          supportEmail="support@example.test"
        />,
      );

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(localStorage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY)).toBe(
        JSON.stringify(attempt),
      );
      expect(mocks.replace).not.toHaveBeenCalled();
    },
  );

  it("forgets a matching attempt on 404 and never settles cached terminal data", async () => {
    localStorage.setItem(CHECKOUT_ATTEMPT_STORAGE_KEY, JSON.stringify(attempt));
    mocks.status.mockReturnValue(
      queryState(purchaseStatus({}), {
        error: new ApiError({
          kind: "not-found",
          safeMessage: "x",
          status: 404,
        }),
        isError: true,
      }),
    );
    await render(
      <PaymentReturn
        hint="cancelled"
        purchase={{ kind: "valid", purchaseId: PURCHASE_ID }}
        supportEmail="support@example.test"
      />,
    );

    await expect
      .poll(() => localStorage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY))
      .toBeNull();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});

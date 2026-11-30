import type {
  PurchaseSubscriptionMutationResponse,
  SubscriptionPlanResponse,
} from "@template/api-client/subscriptions";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  remembered: vi.fn(),
}));

vi.mock("@template/api-react/subscriptions", () => ({
  useEligiblePaymentProviders: () => ({
    data: [
      {
        id: "provider-link",
        name: "Bachs",
        paymentMethodType: "PaymentLink",
        supportsRecurringPayments: false,
      },
    ],
    isPending: false,
  }),
  usePurchaseSubscription: () => ({
    isPending: false,
    mutateAsync: mocks.mutateAsync,
  }),
  useSubscriptionPlans: () => ({ data: [plan], isPending: false }),
}));
vi.mock("@/lib/use-checkout-attempt", () => ({
  useRememberedCheckoutAttempt: () => mocks.remembered(),
}));

import { CheckoutView } from "./checkout-view";

const PLAN_ID = "019a0000-0000-7000-8000-000000000001";
const plan: SubscriptionPlanResponse = {
  billingInterval: "Monthly",
  code: "PRO_MONTHLY",
  currencyCode: "NGN",
  currencyId: "currency-1",
  id: PLAN_ID,
  name: "Pro Monthly",
  price: 750000,
};
const response: PurchaseSubscriptionMutationResponse = {
  expiresAtUtc: null,
  instructionFields: {
    paymentLink: "https://provider.example/checkout/abc",
  },
  merchantReference: "pay_1",
  paymentMethodType: "PaymentLink",
  paymentProviderId: "provider-link",
  paymentProviderName: "Bachs",
  paymentStatus: "Initiated",
  purchaseId: "019a0000-0000-7000-8000-000000000002",
  subscriptionId: "subscription-1",
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.mutateAsync.mockResolvedValue(response);
  mocks.remembered.mockReturnValue({
    autoRenew: true,
    billingAccountOwnerType: "Stakeholder",
    billingInterval: "Monthly",
    createdAtUtc: new Date().toISOString(),
    idempotencyKey: "4d3c3a2e-6f9b-4f43-9a55-0c5b3f6f1a10",
    paymentProviderId: "provider-link",
    planId: PLAN_ID,
  });
});

describe("CheckoutView renewal preference", () => {
  it("submits an enabled preference unchanged for a non-recurring provider", async () => {
    const navigate = vi.fn();
    const screen = await render(
      <CheckoutView navigate={navigate} planId={PLAN_ID} />,
    );

    await expect
      .element(
        screen.getByText(
          /Automatic renewal is requested, but Bachs cannot be charged automatically/,
        ),
      )
      .toBeVisible();
    await screen.getByRole("button", { name: "Pay NGN 7,500.00" }).click();

    await expect.poll(() => mocks.mutateAsync.mock.calls.length).toBe(1);
    expect(mocks.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ autoRenew: true }),
      }),
    );
    expect(navigate).toHaveBeenCalledWith(
      response.instructionFields.paymentLink,
    );
  });

  it("shows the disabled state and submits false when renewal is switched off", async () => {
    const screen = await render(
      <CheckoutView navigate={vi.fn()} planId={PLAN_ID} />,
    );
    await screen
      .getByRole("switch", {
        name: /Renew automatically at the end of each month/,
      })
      .click();

    await expect
      .element(
        screen.getByRole("switch", {
          name: /Renew automatically at the end of each month/,
        }),
      )
      .not.toBeChecked();
    await screen.getByRole("button", { name: "Pay NGN 7,500.00" }).click();

    await expect.poll(() => mocks.mutateAsync.mock.calls.length).toBe(1);
    expect(mocks.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ autoRenew: false }),
      }),
    );
  });
});

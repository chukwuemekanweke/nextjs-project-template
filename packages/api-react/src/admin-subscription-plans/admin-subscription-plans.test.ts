import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import type { AdminSubscriptionPlansClient } from "@template/api-client/admin-subscription-plans";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { adminSubscriptionPlanKeys } from "./admin-subscription-plans.keys";
import {
  createAdminSubscriptionPlanMutationOptions,
  setAdminSubscriptionPlanActivationMutationOptions,
} from "./admin-subscription-plans.mutations";
import { adminSubscriptionPlansQueryOptions } from "./admin-subscription-plans.queries";

function client(
  overrides: Partial<AdminSubscriptionPlansClient> = {},
): AdminSubscriptionPlansClient {
  return {
    create: vi.fn().mockResolvedValue({}),
    list: vi.fn().mockResolvedValue([]),
    setActivation: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
    ...overrides,
  };
}

describe("admin subscription plan queries", () => {
  it("keys lists by the activity filter only", () => {
    expect(adminSubscriptionPlanKeys.list()).toEqual(
      adminSubscriptionPlanKeys.list({ isActive: undefined }),
    );
    expect(adminSubscriptionPlanKeys.list({ isActive: true })).not.toEqual(
      adminSubscriptionPlanKeys.list(),
    );
  });

  it("reads plans through the client", async () => {
    const plans = client();
    const queryClient = new QueryClient();
    await queryClient.fetchQuery(adminSubscriptionPlansQueryOptions(plans));
    expect(plans.list).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("sends the step-up code as a header and refreshes plans on success", async () => {
    const plans = client();
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const request = {
      code: "PRO",
      currencyId: "c",
      isActive: true,
      name: "Pro",
      prices: [{ billingInterval: "Monthly" as const, price: 0 }],
    };
    await new MutationObserver(
      queryClient,
      createAdminSubscriptionPlanMutationOptions(plans, queryClient),
    ).mutate({ request, stepUpCode: "123456" });
    expect(plans.create).toHaveBeenCalledWith(request, {
      headers: { [ADMIN_STEP_UP_CODE_HEADER]: "123456" },
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: adminSubscriptionPlanKeys.all,
    });
  });

  it("never retries a privileged write", async () => {
    const setActivation = vi
      .fn()
      .mockRejectedValue(new Error("proof consumed"));
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: 3 } },
    });
    const observer = new MutationObserver(
      queryClient,
      setAdminSubscriptionPlanActivationMutationOptions(
        client({ setActivation }),
        queryClient,
      ),
    );
    await expect(
      observer.mutate({
        planId: "p",
        request: { isActive: false },
        stepUpCode: "123456",
      }),
    ).rejects.toThrow("proof consumed");
    expect(setActivation).toHaveBeenCalledTimes(1);
  });
});

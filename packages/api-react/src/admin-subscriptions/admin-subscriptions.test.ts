import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import type { AdminSubscriptionsClient } from "@template/api-client/admin-subscriptions";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { adminSubscriptionKeys } from "./admin-subscriptions.keys";
import {
  cancelAdminSubscriptionImmediatelyMutationOptions,
  retryAdminSubscriptionFulfillmentMutationOptions,
} from "./admin-subscriptions.mutations";
import { adminSubscriptionsListQueryOptions } from "./admin-subscriptions.queries";

function client(
  overrides: Partial<AdminSubscriptionsClient> = {},
): AdminSubscriptionsClient {
  return {
    cancelAtPeriodEnd: vi.fn().mockResolvedValue({}),
    cancelImmediately: vi.fn().mockResolvedValue({}),
    detail: vi.fn().mockResolvedValue({}),
    list: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
    retryPurchaseFulfillment: vi.fn().mockResolvedValue({ status: 1 }),
    ...overrides,
  };
}

const variables = {
  reason: "Fraud review",
  stepUpCode: "123456",
  subscriptionId: "s1",
  tenantId: "t1",
};

describe("admin subscription queries", () => {
  it("keys lists by normalized filters, never by cursor", () => {
    expect(adminSubscriptionKeys.list({ status: "Active" })).toEqual(
      adminSubscriptionKeys.list({ planId: undefined, status: "Active" }),
    );
    expect(adminSubscriptionKeys.list({ status: "Active" })).not.toEqual(
      adminSubscriptionKeys.list({ status: "Expired" }),
    );
  });

  it("continues pages from the backend cursor", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({
        items: [{ subscriptionId: "a" }],
        nextCursor: "c2",
      })
      .mockResolvedValueOnce({
        items: [{ subscriptionId: "b" }],
        nextCursor: null,
      });
    const queryClient = new QueryClient();
    const options = adminSubscriptionsListQueryOptions(client({ list }), {
      limit: 20,
    });
    await queryClient.fetchInfiniteQuery({ ...options, pages: 2 });
    expect(list.mock.calls.map((call) => call[0].cursor)).toEqual([
      undefined,
      "c2",
    ]);
  });

  it("sends the step-up code as a header and re-reads list and detail", async () => {
    const subscriptions = client();
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    await new MutationObserver(
      queryClient,
      cancelAdminSubscriptionImmediatelyMutationOptions(
        subscriptions,
        queryClient,
      ),
    ).mutate(variables);
    expect(subscriptions.cancelImmediately).toHaveBeenCalledWith(
      { subscriptionId: "s1" },
      { reason: "Fraud review", tenantId: "t1" },
      { headers: { [ADMIN_STEP_UP_CODE_HEADER]: "123456" } },
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: adminSubscriptionKeys.lists(),
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: [...adminSubscriptionKeys.details(), "s1"],
    });
  });

  it("never retries a lifecycle action", async () => {
    const retryPurchaseFulfillment = vi
      .fn()
      .mockRejectedValue(new Error("proof consumed"));
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: 3 } },
    });
    await expect(
      new MutationObserver(
        queryClient,
        retryAdminSubscriptionFulfillmentMutationOptions(
          client({ retryPurchaseFulfillment }),
          queryClient,
        ),
      ).mutate(variables),
    ).rejects.toThrow("proof consumed");
    expect(retryPurchaseFulfillment).toHaveBeenCalledTimes(1);
  });
});

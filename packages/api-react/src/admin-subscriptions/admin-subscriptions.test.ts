import { ADMIN_STEP_UP_CODE_HEADER } from "@template/api-client";
import type { AdminSubscriptionsClient } from "@template/api-client/admin-subscriptions";
import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { adminSubscriptionKeys } from "./admin-subscriptions.keys";
import { adminUserKeys } from "../admin-users/admin-users.keys";
import {
  allocateAdminSubscriptionMutationOptions,
  cancelAdminSubscriptionImmediatelyMutationOptions,
  retryAdminSubscriptionFulfillmentMutationOptions,
} from "./admin-subscriptions.mutations";
import { adminSubscriptionsListQueryOptions } from "./admin-subscriptions.queries";

function client(
  overrides: Partial<AdminSubscriptionsClient> = {},
): AdminSubscriptionsClient {
  return {
    allocate: vi.fn().mockResolvedValue({}),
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

describe("admin subscription allocation mutation", () => {
  const request = {
    allocationSource: "AdminAllocation",
    billingAccountOwnerType: "Tenant",
    billingInterval: "Monthly",
    idempotencyKey: "5f0c8b9e-2a7d-4c1e-9b3f-8d6a4e2c1b0a",
    planId: "p1",
    reason: "Partner launch",
    tenantId: "t1",
  } as const;
  const allocation = { status: "Active", subscriptionId: "s9" };

  const allocateWith = (status: number) =>
    vi.fn<AdminSubscriptionsClient["allocate"]>((_request, options) => {
      options?.onResponse?.({ headers: {}, status, statusText: "" });
      return Promise.resolve(
        allocation as Awaited<ReturnType<AdminSubscriptionsClient["allocate"]>>,
      );
    });

  it("sends the exact request with the code header and reports a new allocation", async () => {
    const allocate = allocateWith(201);
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const result = await new MutationObserver(
      queryClient,
      allocateAdminSubscriptionMutationOptions(
        client({ allocate }),
        queryClient,
      ),
    ).mutate({ request, stepUpCode: "123456" });
    expect(allocate).toHaveBeenCalledWith(request, {
      headers: { [ADMIN_STEP_UP_CODE_HEADER]: "123456" },
      onResponse: expect.any(Function),
    });
    expect(result).toEqual({ allocation, replayed: false });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: adminSubscriptionKeys.lists(),
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: [...adminSubscriptionKeys.details(), "s9"],
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: adminUserKeys.details(),
    });
  });

  it("reports a 200 response as an idempotent replay", async () => {
    const queryClient = new QueryClient();
    const result = await new MutationObserver(
      queryClient,
      allocateAdminSubscriptionMutationOptions(
        client({ allocate: allocateWith(200) }),
        queryClient,
      ),
    ).mutate({ request, stepUpCode: "123456" });
    expect(result.replayed).toBe(true);
  });

  it("never retries and keeps no cached variables", async () => {
    const allocate = vi.fn().mockRejectedValue(new Error("network"));
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: 3 } },
    });
    const options = allocateAdminSubscriptionMutationOptions(
      client({ allocate }),
      queryClient,
    );
    expect(options.gcTime).toBe(0);
    await expect(
      new MutationObserver(queryClient, options).mutate({
        request,
        stepUpCode: "123456",
      }),
    ).rejects.toThrow("network");
    expect(allocate).toHaveBeenCalledTimes(1);
  });
});

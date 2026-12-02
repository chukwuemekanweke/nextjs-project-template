import type { AdminPaymentsClient } from "@template/api-client/admin-payments";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { adminPaymentsKeys } from "./admin-payments.keys";
import {
  adminPaymentDetailQueryOptions,
  adminPaymentsListQueryOptions,
  isUuid,
} from "./admin-payments.queries";

describe("admin payment queries", () => {
  it("keeps the evolving cursor out of identity and forwards cancellation", async () => {
    const client = {
      list: vi
        .fn()
        .mockResolvedValueOnce({ items: [], nextCursor: "opaque-2" })
        .mockResolvedValueOnce({ items: [], nextCursor: null }),
    } as unknown as AdminPaymentsClient;
    const query = { limit: 20, paymentStatus: "Failed" as const };
    const cache = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const result = await cache.fetchInfiniteQuery({
      ...adminPaymentsListQueryOptions(client, query),
      pages: 2,
    });
    expect(adminPaymentsKeys.list(query)).toEqual([
      "admin-payments",
      "list",
      query,
    ]);
    expect(client.list).toHaveBeenNthCalledWith(
      1,
      { ...query, cursor: undefined },
      { signal: expect.any(AbortSignal) },
    );
    expect(client.list).toHaveBeenNthCalledWith(
      2,
      { ...query, cursor: "opaque-2" },
      { signal: expect.any(AbortSignal) },
    );
    expect(result.pages).toHaveLength(2);
  });

  it("disables malformed detail identifiers", () => {
    const client = {} as AdminPaymentsClient;
    expect(isUuid("not-a-guid")).toBe(false);
    expect(adminPaymentDetailQueryOptions(client, "not-a-guid").enabled).toBe(
      false,
    );
  });
});

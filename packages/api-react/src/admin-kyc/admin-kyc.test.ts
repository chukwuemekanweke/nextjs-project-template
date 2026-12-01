import type { AdminKycClient } from "@template/api-client/admin-kyc";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { adminKycKeys } from "./admin-kyc.keys";
import { adminKycListQueryOptions } from "./admin-kyc.queries";
describe("admin KYC queries", () => {
  it("isolates opaque cursors and forwards cancellation", async () => {
    const client = {
      list: vi.fn().mockResolvedValue({ items: [], nextCursor: null }),
    } as unknown as AdminKycClient;
    const query = { cursor: "opaque-1", limit: 20, status: "Pending" };
    const cache = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    await cache.fetchQuery(adminKycListQueryOptions(client, query));
    expect(adminKycKeys.list(query)).not.toEqual(
      adminKycKeys.list({ ...query, cursor: "opaque-2" }),
    );
    expect(client.list).toHaveBeenCalledWith(query, {
      signal: expect.any(AbortSignal),
    });
  });
});

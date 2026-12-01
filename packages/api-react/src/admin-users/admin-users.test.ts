import type { AdminUsersClient } from "@template/api-client/admin-users";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { adminUserKeys } from "./admin-users.keys";
import { lockAdminUserMutationOptions } from "./admin-users.mutations";
import { adminUsersListQueryOptions } from "./admin-users.queries";

function client(): AdminUsersClient {
  return {
    list: vi.fn().mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 25,
      totalCount: 0,
      totalPages: 0,
    }),
    lock: vi.fn().mockResolvedValue({ changed: true }),
  } as unknown as AdminUsersClient;
}

describe("admin user queries", () => {
  it("isolates every effective list parameter and forwards cancellation", async () => {
    const api = client();
    const query = { isLocked: true, page: 2, pageSize: 25, search: "ada" };
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    await queryClient.fetchQuery(adminUsersListQueryOptions(api, query));

    expect(adminUserKeys.list(query)).toEqual(["admin-users", "list", query]);
    expect(api.list).toHaveBeenCalledWith(query, {
      signal: expect.any(AbortSignal),
    });
    expect(adminUserKeys.list({ ...query, page: 3 })).not.toEqual(
      adminUserKeys.list(query),
    );
  });
});

describe("admin user mutations", () => {
  it("does not retry and targets list and detail invalidation", async () => {
    const api = client();
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const options = lockAdminUserMutationOptions(api, queryClient);

    await options.mutationFn?.(
      {
        userId: "user-1",
        reason: "Security review",
      },
      undefined as never,
    );
    await options.onSuccess?.(
      { changed: true } as never,
      { userId: "user-1", reason: "Security review" },
      undefined as never,
      {} as never,
    );

    expect(options.retry).toBe(false);
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: adminUserKeys.lists(),
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: adminUserKeys.detail("user-1"),
    });
  });
});

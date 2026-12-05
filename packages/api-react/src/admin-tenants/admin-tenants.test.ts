import type { AdminTenantsClient } from "@template/api-client/admin-tenants";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { adminTenantKeys } from "./admin-tenants.keys";
import { adminTenantsQueryOptions } from "./admin-tenants.queries";

describe("admin tenant directory queries", () => {
  it("keys searches by trimmed text and never by cursor", () => {
    expect(adminTenantKeys.list({ search: " acme " })).toEqual(
      adminTenantKeys.list({ search: "acme" }),
    );
    expect(adminTenantKeys.list({ search: "  " })).toEqual(
      adminTenantKeys.list({}),
    );
    expect(adminTenantKeys.list({ search: "acme" })).not.toEqual(
      adminTenantKeys.list({ search: "acm" }),
    );
  });

  it("sends the trimmed search and continues from the backend cursor", async () => {
    const list = vi
      .fn<AdminTenantsClient["list"]>()
      .mockResolvedValueOnce({
        items: [{ id: "a", name: "A" }],
        nextCursor: "c2",
      })
      .mockResolvedValueOnce({
        items: [{ id: "b", name: "B" }],
        nextCursor: null,
      });
    const options = adminTenantsQueryOptions(
      { list },
      { limit: 20, search: " ac " },
    );
    await new QueryClient().fetchInfiniteQuery({ ...options, pages: 2 });
    expect(list.mock.calls.map((call) => call[0])).toEqual([
      { cursor: undefined, limit: 20, search: "ac" },
      { cursor: "c2", limit: 20, search: "ac" },
    ]);
    expect(list.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});

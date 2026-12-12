import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: vi.fn(async () => ({
    adminUsers: { list: mocks.list },
  })),
}));

import { GET } from "./route";

beforeEach(() => mocks.list.mockReset());

describe("admin users BFF", () => {
  it("forwards filters, limit and an opaque cursor without obsolete pages", async () => {
    mocks.list.mockResolvedValue({ items: [], nextCursor: null });
    const response = await GET(
      new Request(
        "http://app.test/api/v1/admin/users?Search=ada&Role=Administrator&IsLocked=true&TenantId=tenant-1&Cursor=opaque%2F%2B+token&Limit=25&Page=2&PageSize=25",
      ),
    );

    expect(response.status).toBe(200);
    expect(mocks.list).toHaveBeenCalledWith({
      cursor: "opaque/+ token",
      isLocked: true,
      limit: 25,
      role: "Administrator",
      search: "ada",
      tenantId: "tenant-1",
    });
  });
});

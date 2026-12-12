import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ users: vi.fn() }));

vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: vi.fn(async () => ({
    adminRegistrationAnalytics: { users: mocks.users },
  })),
}));

import { GET } from "./route";

beforeEach(() => mocks.users.mockReset());

describe("registration users BFF", () => {
  it("forwards range, tenant, limit and an opaque cursor", async () => {
    mocks.users.mockResolvedValue({ items: [], nextCursor: null });
    const response = await GET(
      new Request(
        "http://app.test/api/v1/admin/users/registrations?From=2026-11-01&To=2026-11-30&TenantId=tenant-1&Cursor=opaque%2F%2B+token&Limit=20&Page=2",
      ),
    );

    expect(response.status).toBe(200);
    expect(mocks.users).toHaveBeenCalledWith({
      cursor: "opaque/+ token",
      from: "2026-11-01",
      limit: 20,
      tenantId: "tenant-1",
      to: "2026-11-30",
    });
  });
});

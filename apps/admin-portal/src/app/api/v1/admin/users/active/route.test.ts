import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ users: vi.fn() }));

vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: vi.fn(async () => ({
    adminActiveUserAnalytics: { users: mocks.users },
  })),
}));

import { GET } from "./route";

beforeEach(() => mocks.users.mockReset());

describe("active-user list BFF", () => {
  it("allowlists the selected day, opaque cursor and bounded limit", async () => {
    mocks.users.mockResolvedValue({ items: [] });
    const response = await GET(
      new Request(
        "http://app.test/api/v1/admin/users/active?Date=2024-02-29&Cursor=opaque%2F%2B+token&Limit=20&Page=2&TenantId=tenant-1",
      ),
    );
    expect(response.status).toBe(200);
    expect(mocks.users).toHaveBeenCalledWith({
      date: "2024-02-29",
      cursor: "opaque/+ token",
      limit: 20,
      tenantId: "tenant-1",
    });
  });

  it("rejects missing or invalid dates without a backend request", async () => {
    const response = await GET(
      new Request("http://app.test/api/v1/admin/users/active?Date=2026-02-30"),
    );
    expect(response.status).toBe(400);
    expect(mocks.users).not.toHaveBeenCalled();
  });
});

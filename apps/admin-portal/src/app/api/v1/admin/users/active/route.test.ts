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
  it("allowlists the selected day and positive page", async () => {
    mocks.users.mockResolvedValue({ items: [] });
    const response = await GET(
      new Request(
        "http://app.test/api/v1/admin/users/active?Date=2024-02-29&Page=2&PageSize=99&TenantId=ignored",
      ),
    );
    expect(response.status).toBe(200);
    expect(mocks.users).toHaveBeenCalledWith({
      date: "2024-02-29",
      page: 2,
      pageSize: 20,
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

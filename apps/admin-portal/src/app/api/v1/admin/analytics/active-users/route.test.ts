import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ analytics: vi.fn() }));

vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: vi.fn(async () => ({
    adminActiveUserAnalytics: { analytics: mocks.analytics },
  })),
}));

import { GET } from "./route";

beforeEach(() => mocks.analytics.mockReset());

describe("active-user analytics BFF", () => {
  it("allowlists a valid inclusive UTC range", async () => {
    mocks.analytics.mockResolvedValue({ timeline: [] });
    const response = await GET(
      new Request(
        "http://app.test/api/v1/admin/analytics/active-users?From=2024-02-29&To=2024-03-01&Interval=Week&TenantId=ignored",
      ),
    );
    expect(response.status).toBe(200);
    expect(mocks.analytics).toHaveBeenCalledWith({
      from: "2024-02-29",
      to: "2024-03-01",
    });
  });

  it("rejects invalid ranges before making a backend request", async () => {
    const response = await GET(
      new Request(
        "http://app.test/api/v1/admin/analytics/active-users?From=2026-02-30&To=2026-02-01",
      ),
    );
    expect(response.status).toBe(400);
    expect(mocks.analytics).not.toHaveBeenCalled();
  });
});

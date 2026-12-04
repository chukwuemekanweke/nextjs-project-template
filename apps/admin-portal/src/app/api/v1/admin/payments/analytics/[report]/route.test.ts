import { ApiError } from "@template/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const analytics = vi.hoisted(() => ({
  intents: vi.fn(),
  providers: vi.fn(),
  statuses: vi.fn(),
  summary: vi.fn(),
  timeline: vi.fn(),
}));
vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: async () => ({ adminPaymentAnalytics: analytics }),
}));

import { GET, parsePaymentAnalyticsRequest } from "./route";

const base = "https://admin.test/api/v1/admin/payments/analytics";
const currencyId = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";
const call = (report: string, query = "") =>
  GET(new Request(`${base}/${report}${query}`), {
    params: Promise.resolve({ report }),
  });

describe("admin payment analytics BFF", () => {
  beforeEach(() => {
    for (const fn of Object.values(analytics)) fn.mockReset();
  });

  it("forwards only allowlisted, validated filters as DateOnly values", () => {
    expect(
      parsePaymentAnalyticsRequest(
        `${base}/timeline?From=2024-02-01&To=2024-02-29&CurrencyId=${currencyId}&PaymentStatus=Failed&PaymentIntent=Subscription&Interval=Week&TenantId=${currencyId}&accessToken=secret`,
      ),
    ).toEqual({
      interval: "Week",
      ok: true,
      query: {
        currencyId,
        from: "2024-02-01",
        paymentIntent: "Subscription",
        paymentProviderId: undefined,
        paymentStatus: "Failed",
        to: "2024-02-29",
      },
    });
  });

  it("rejects malformed dates, ids, enums and intervals before calling the API", async () => {
    for (const query of [
      "?From=2024-02-30",
      "?From=2024-03-02&To=2024-03-01",
      "?From=2024-02-01T00:00:00Z",
      "?CurrencyId=NGN",
      "?PaymentStatus=Paid",
      "?PaymentIntent=Refund",
      "?Interval=Hour",
    ]) {
      const response = await call("summary", query);
      expect(response.status, query).toBe(400);
    }
    expect(analytics.summary).not.toHaveBeenCalled();
  });

  it("serves only the five documented reports", async () => {
    const response = await call("transactions");
    expect(response.status).toBe(404);
  });

  it("passes the timeline interval and returns the backend body", async () => {
    analytics.timeline.mockResolvedValue({ buckets: [], interval: "Month" });
    const response = await call(
      "timeline",
      "?From=2026-01-01&To=2026-11-30&Interval=Month",
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      buckets: [],
      interval: "Month",
    });
    expect(analytics.timeline).toHaveBeenCalledWith({
      currencyId: undefined,
      from: "2026-01-01",
      interval: "Month",
      paymentIntent: undefined,
      paymentProviderId: undefined,
      paymentStatus: undefined,
      to: "2026-11-30",
    });
  });

  it("propagates a backend 403 without leaking details", async () => {
    analytics.providers.mockImplementation(() =>
      Promise.reject(
        new ApiError({
          kind: "forbidden",
          safeMessage: "You do not have permission.",
          status: 403,
          title: "Forbidden",
        }),
      ),
    );
    const response = await call("providers");
    expect(response.status).toBe(403);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.status).toBe(403);
    expect(JSON.stringify(body)).not.toMatch(/token|authorization/i);
  });
});

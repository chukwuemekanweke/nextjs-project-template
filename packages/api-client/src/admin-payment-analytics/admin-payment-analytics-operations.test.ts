import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import { ApiError } from "../client";

const base = "http://api.test";
const analytics = `${base}/api/v1/admin/payments/analytics`;
const server = setupServer();
const client = () => createApiClient({ baseUrl: base });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const filters = {
  currencyId: "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10",
  from: "2024-02-01",
  paymentIntent: "Subscription",
  paymentProviderId: "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33",
  paymentStatus: "Failed",
  to: "2024-02-29",
} as const;

const expectedParams = {
  CurrencyId: filters.currencyId,
  From: "2024-02-01",
  PaymentIntent: "Subscription",
  PaymentProviderId: filters.paymentProviderId,
  PaymentStatus: "Failed",
  To: "2024-02-29",
};

describe("admin payment analytics operations", () => {
  it("sends DateOnly bounds and backend enum names unchanged", async () => {
    const response = {
      currencies: [
        {
          attemptedVolume: 3001,
          averageSuccessfulTransactionValue: 1250.5,
          cancelledVolume: 0,
          currencyCode: "NGN",
          currencyId: filters.currencyId,
          expiredVolume: 0,
          failedVolume: 500,
          processingVolume: 0,
          successfulVolume: 2501,
          transactionCount: 3,
          underpaidCount: 0,
          underpaidVolume: 0,
        },
      ],
      processingCount: 0,
      successRate: 66.67,
      successfulCount: 2,
      transactionCount: 3,
      underpaidCount: 0,
      unsuccessfulCount: 1,
    };
    server.use(
      http.get(`${analytics}/summary`, ({ request }) => {
        expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual(
          expectedParams,
        );
        return HttpResponse.json(response);
      }),
    );

    const result = await client().adminPaymentAnalytics.summary(filters);
    expect(result).toEqual(response);
    // Fractional minor units and rates are passed through, not rounded.
    expect(result.currencies[0]?.averageSuccessfulTransactionValue).toBe(
      1250.5,
    );
    expect(result.successRate).toBe(66.67);
  });

  it("adds the interval only to the timeline request", async () => {
    server.use(
      http.get(`${analytics}/timeline`, ({ request }) => {
        expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
          From: "2024-02-01",
          Interval: "Week",
          To: "2024-02-29",
        });
        return HttpResponse.json({ buckets: [], interval: "Week" });
      }),
      http.get(`${analytics}/statuses`, ({ request }) => {
        expect(new URL(request.url).searchParams.has("Interval")).toBe(false);
        return HttpResponse.json({ statuses: [] });
      }),
    );

    await expect(
      client().adminPaymentAnalytics.timeline({
        from: "2024-02-01",
        interval: "Week",
        to: "2024-02-29",
      }),
    ).resolves.toEqual({ buckets: [], interval: "Week" });
    await expect(
      client().adminPaymentAnalytics.statuses({
        from: "2024-02-01",
        to: "2024-02-29",
      }),
    ).resolves.toEqual({ statuses: [] });
  });

  it("omits unset filters and reads the provider and intent breakdowns", async () => {
    server.use(
      http.get(`${analytics}/providers`, ({ request }) => {
        expect(new URL(request.url).search).toBe("");
        return HttpResponse.json({ providers: [] });
      }),
      http.get(`${analytics}/intents`, ({ request }) => {
        expect(new URL(request.url).search).toBe("");
        return HttpResponse.json({ intents: [] });
      }),
    );
    await expect(client().adminPaymentAnalytics.providers({})).resolves.toEqual(
      { providers: [] },
    );
    await expect(client().adminPaymentAnalytics.intents({})).resolves.toEqual({
      intents: [],
    });
  });

  it("normalizes forbidden and validation responses", async () => {
    server.use(
      http.get(`${analytics}/summary`, () =>
        HttpResponse.json(
          { status: 403, title: "Forbidden" },
          {
            status: 403,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      ),
      http.get(`${analytics}/timeline`, () =>
        HttpResponse.json(
          {
            errors: { "": ["The inclusive reporting range must be valid."] },
            status: 400,
            title: "One or more validation errors occurred.",
          },
          {
            status: 400,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      ),
    );
    await expect(
      client().adminPaymentAnalytics.summary({}),
    ).rejects.toMatchObject({ kind: "forbidden", status: 403 });
    const failure = await client()
      .adminPaymentAnalytics.timeline({ interval: "Day" })
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).kind).toBe("validation");
  });
});

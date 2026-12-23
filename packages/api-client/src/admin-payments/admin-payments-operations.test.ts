import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import {
  getAdminPaymentDetail,
  listAdminPaymentProviders,
  listAdminPayments,
} from "./operations";

const server = setupServer();
const client = () => createApiClient({ baseUrl: "http://api.test" });
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("admin payment operations", () => {
  it("serializes exact filters and an escaped opaque cursor", async () => {
    server.use(
      http.get("http://api.test/api/v1/admin/payments", ({ request }) => {
        expect(new URL(request.url).searchParams.toString()).toBe(
          "PaymentProviderId=provider-id&CurrencyId=currency-id&PaymentIntent=Subscription&PaymentStatus=Underpaid&CreatedFromUtc=2024-02-29T00%3A00%3A00Z&CreatedToUtc=2024-03-01T00%3A00%3A00Z&Search=merchant+ref&Cursor=opaque%2B%2F%3D&Limit=20",
        );
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    await listAdminPayments(client(), {
      createdFromUtc: "2024-02-29T00:00:00Z",
      createdToUtc: "2024-03-01T00:00:00Z",
      currencyId: "currency-id",
      cursor: "opaque+/=",
      limit: 20,
      paymentIntent: "Subscription",
      paymentProviderId: "provider-id",
      paymentStatus: "Underpaid",
      search: "merchant ref",
    });
  });

  it("calls detail and provider reads without leaking unsupported params", async () => {
    const id = "01900000-0000-7000-8000-000000000001";
    server.use(
      http.get(`http://api.test/api/v1/admin/payments/${id}`, ({ request }) => {
        expect(new URL(request.url).search).toBe("?WebhookHistoryLimit=50");
        return HttpResponse.json({ transactionId: id });
      }),
      http.get("http://api.test/api/v1/payment-providers", ({ request }) => {
        expect(new URL(request.url).search).toBe("");
        return HttpResponse.json([]);
      }),
    );
    await getAdminPaymentDetail(
      client(),
      { paymentId: id },
      { webhookHistoryLimit: 50 },
    );
    await expect(listAdminPaymentProviders(client())).resolves.toEqual([]);
  });

  it("sets payment-provider activation with the exact reason and proof header", async () => {
    const id = "01900000-0000-7000-8000-000000000001";
    server.use(
      http.put(
        `http://api.test/api/v1/payment-providers/${id}/activation`,
        async ({ request }) => {
          expect(request.headers.get("X-Step-Up-Authorization")).toBe("proof");
          expect(await request.json()).toEqual({
            isActive: false,
            reason: "Provider outage",
          });
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );
    await expect(
      client().adminPayments.setProviderActivation(
        { providerId: id },
        { isActive: false, reason: "Provider outage" },
        { headers: { "X-Step-Up-Authorization": "proof" } },
      ),
    ).resolves.toBeUndefined();
  });
});

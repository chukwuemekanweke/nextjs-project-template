import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server-api", () => ({ createAppServerApiClient: vi.fn() }));
vi.mock("@/lib/api-route-error", () => ({ apiRouteError: vi.fn() }));

import { adminPaymentsQuery } from "./route";

describe("admin payments BFF query", () => {
  it("forwards only the allowlisted backend fields", () => {
    expect(
      adminPaymentsQuery(
        "https://admin.test/api/v1/admin/payments?PaymentProviderId=provider-id&CurrencyId=currency-id&PaymentIntent=Subscription&PaymentStatus=Underpaid&CreatedFromUtc=2024-02-29T00%3A00%3A00Z&CreatedToUtc=2024-03-01T00%3A00%3A00Z&Search=merchant&Cursor=opaque%2Bcursor&Limit=20&Interval=Day&accessToken=secret",
      ),
    ).toEqual({
      createdFromUtc: "2024-02-29T00:00:00Z",
      createdToUtc: "2024-03-01T00:00:00Z",
      currencyId: "currency-id",
      cursor: "opaque+cursor",
      limit: 20,
      paymentIntent: "Subscription",
      paymentProviderId: "provider-id",
      paymentStatus: "Underpaid",
      paymentMethodType: undefined,
      search: "merchant",
      stakeholderId: undefined,
      tenantId: undefined,
    });
  });
});

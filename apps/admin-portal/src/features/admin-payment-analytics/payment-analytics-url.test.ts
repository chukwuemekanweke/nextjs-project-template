import { describe, expect, it } from "vitest";
import {
  isValidAnalyticsRange,
  paymentAnalyticsQuery,
  paymentTransactionsHref,
  readPaymentAnalyticsFilters,
  serializePaymentAnalyticsFilters,
} from "./payment-analytics-url";
import { parsePaymentFilters } from "../admin-payments/payments-model";

const NGN = "11111111-1111-4111-8111-111111111111";
const now = new Date("2026-11-30T15:00:00Z");

describe("payment analytics URL state", () => {
  it("round-trips supported filters and drops unknown values", () => {
    const filters = readPaymentAnalyticsFilters(
      new URLSearchParams(
        `range=custom&from=2026-11-01&to=2026-11-30&interval=month&currencyId=${NGN}&providerId=not-a-guid&intent=Refund&status=Failed&token=secret`,
      ),
      now,
    );
    expect(filters).toEqual({
      currency: NGN,
      customRange: { end: "2026-11-30", start: "2026-11-01" },
      intent: "",
      interval: "month",
      provider: "",
      range: "custom",
      status: "Failed",
    });
    expect(serializePaymentAnalyticsFilters(filters)).toBe(
      `range=custom&from=2026-11-01&to=2026-11-30&interval=month&currencyId=${NGN}&status=Failed`,
    );
  });

  it("falls back to the last 30 UTC days for an invalid or oversized range", () => {
    expect(
      isValidAnalyticsRange({ end: "2026-12-31", start: "2025-12-30" }),
    ).toBe(false);
    expect(
      isValidAnalyticsRange({ end: "2026-12-31", start: "2025-12-31" }),
    ).toBe(true);
    const filters = readPaymentAnalyticsFilters(
      new URLSearchParams("range=custom&from=2026-11-30&to=2026-11-01"),
      now,
    );
    expect(filters.range).toBe("30d");
    expect(paymentAnalyticsQuery(filters, now)).toEqual({
      currencyId: undefined,
      from: "2026-11-01",
      paymentIntent: undefined,
      paymentProviderId: undefined,
      paymentStatus: undefined,
      to: "2026-11-30",
    });
  });

  it("sends reporting days as DateOnly values, not timestamps", () => {
    const query = paymentAnalyticsQuery(
      readPaymentAnalyticsFilters(
        new URLSearchParams("range=custom&from=2024-02-29&to=2024-02-29"),
        now,
      ),
      now,
    );
    expect(query.from).toBe("2024-02-29");
    expect(query.to).toBe("2024-02-29");
  });

  it("builds drill-down links the transactions list reads identically", () => {
    const href = paymentTransactionsHref({
      currencyId: NGN,
      intent: "WalletTopUp",
      range: { end: "2026-11-30", start: "2026-11-01" },
      status: "Failed",
    });
    const params = new URL(href, "https://admin.test").searchParams;
    expect(href.startsWith("/payments?")).toBe(true);
    expect(parsePaymentFilters(params)).toMatchObject({
      currency: NGN,
      from: "2026-11-01",
      intent: "WalletTopUp",
      range: "custom",
      status: "Failed",
      to: "2026-11-30",
    });
    // Unsupported values are never written into the link.
    expect(
      paymentTransactionsHref({
        intent: "Refund",
        range: { end: "2026-11-30", start: "2026-11-01" },
        status: "Paid",
      }),
    ).toBe("/payments?range=custom&from=2026-11-01&to=2026-11-30");
  });
});

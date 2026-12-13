import { describe, expect, it } from "vitest";
import { billingDocumentListHref } from "./billing-document-list-state";

describe("billingDocumentListHref", () => {
  it("associates a continuation cursor with the current filters", () => {
    expect(
      billingDocumentListHref(
        "/billing/invoices",
        new URLSearchParams("status=Issued&from=2026-12-01"),
        "opaque/+cursor",
      ),
    ).toBe(
      "/billing/invoices?status=Issued&from=2026-12-01&cursor=opaque%2F%2Bcursor",
    );
  });

  it("resets the cursor when a filter or receipt source changes", () => {
    const params = new URLSearchParams(
      "source=SubscriptionPurchase&from=2026-12-01&cursor=stale",
    );
    expect(
      billingDocumentListHref("/billing/receipts", params, undefined, {
        source: "SubscriptionRenewal",
      }),
    ).toBe("/billing/receipts?source=SubscriptionRenewal&from=2026-12-01");
  });

  it("returns to the first page while preserving selected filters", () => {
    expect(
      billingDocumentListHref(
        "/billing/invoices",
        new URLSearchParams("status=Paid&to=2026-12-13&cursor=invalid"),
      ),
    ).toBe("/billing/invoices?status=Paid&to=2026-12-13");
  });
});

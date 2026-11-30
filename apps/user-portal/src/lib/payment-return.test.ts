import { describe, expect, it } from "vitest";
import {
  canonicalPaymentReturnRoute,
  isAwaitingBackend,
  parsePaymentReturnPurchaseParameter,
  resolvePaymentReturnPurchase,
  resolvePaymentReturnView,
  type ProviderReturnHint,
} from "./payment-return";

const HINTS: ProviderReturnHint[] = ["success", "cancelled", undefined];
const PURCHASE_ID = "019a0000-0000-7000-8000-000000000002";
const OTHER_PURCHASE_ID = "019a0000-0000-7000-8000-000000000003";
const attempt = {
  autoRenew: true,
  billingAccountOwnerType: "Stakeholder" as const,
  billingInterval: "Monthly",
  createdAtUtc: "2026-11-23T12:00:00Z",
  idempotencyKey: "4d3c3a2e-6f9b-4f43-9a55-0c5b3f6f1a10",
  paymentProviderId: "provider-link",
  planId: "019a0000-0000-7000-8000-000000000001",
  purchaseId: PURCHASE_ID,
};
const view = (status: string, hint: ProviderReturnHint) =>
  resolvePaymentReturnView({ status }, hint);

describe("resolvePaymentReturnView", () => {
  it("shows success only for a backend-confirmed active subscription", () => {
    for (const hint of HINTS) {
      expect(view("SubscriptionActive", hint)).toBe("active");
      expect(view("SubscriptionScheduled", hint)).toBe("scheduled");
    }
  });

  it("never treats a paid but unfulfilled purchase as activated", () => {
    for (const hint of HINTS) {
      expect(view("PaymentSucceededFulfillmentPending", hint)).toBe(
        "activating",
      );
    }
  });

  it("does not let a success redirect override a failed or pending payment", () => {
    expect(view("PaymentFailed", "success")).toBe("failed");
    expect(view("PaymentExpired", "success")).toBe("expired");
    expect(view("PaymentUnderpaid", "success")).toBe("underpaid");
    expect(view("PaymentPending", "success")).toBe("pending");
    expect(view("PurchaseInitiated", "success")).toBe("pending");
  });

  it("does not let a cancel redirect override a paid purchase", () => {
    expect(view("SubscriptionActive", "cancelled")).toBe("active");
    expect(view("PaymentSucceededFulfillmentPending", "cancelled")).toBe(
      "activating",
    );
    expect(view("FulfillmentBlocked", "cancelled")).toBe("blocked");
  });

  it("does not declare cancellation while the backend has no final payment state", () => {
    expect(view("PaymentPending", "cancelled")).toBe("not-completed");
    expect(view("PurchaseInitiated", "cancelled")).toBe("not-completed");
  });

  it("keeps backend failure distinct from cancellation on every route", () => {
    expect(view("PaymentFailed", "cancelled")).toBe("failed");
    expect(view("PaymentCancelled", "cancelled")).toBe("cancelled");
    expect(view("PaymentCancelled", undefined)).toBe("cancelled");
    expect(view("PaymentFailed", undefined)).toBe("failed");
  });

  it("handles ended subscriptions and unknown future statuses safely", () => {
    expect(view("SubscriptionCancelled", "success")).toBe("subscription-ended");
    expect(view("SubscriptionExpired", undefined)).toBe("subscription-ended");
    expect(view("SomethingNew", "success")).toBe("unknown");
  });
});

describe("canonicalPaymentReturnRoute", () => {
  it("moves confirmed outcomes to their matching route", () => {
    expect(
      canonicalPaymentReturnRoute("active", "cancelled", PURCHASE_ID),
    ).toBe(`/billing/checkout/success?purchaseId=${PURCHASE_ID}`);
    expect(canonicalPaymentReturnRoute("active", undefined, PURCHASE_ID)).toBe(
      `/billing/checkout/success?purchaseId=${PURCHASE_ID}`,
    );
    expect(
      canonicalPaymentReturnRoute("cancelled", "success", PURCHASE_ID),
    ).toBe(`/billing/checkout/cancelled?purchaseId=${PURCHASE_ID}`);
    expect(
      canonicalPaymentReturnRoute("cancelled", undefined, PURCHASE_ID),
    ).toBe(`/billing/checkout/cancelled?purchaseId=${PURCHASE_ID}`);
  });

  it("stays put when already on the matching route or not yet final", () => {
    expect(
      canonicalPaymentReturnRoute("active", "success", PURCHASE_ID),
    ).toBeUndefined();
    expect(
      canonicalPaymentReturnRoute("cancelled", "cancelled", PURCHASE_ID),
    ).toBeUndefined();
    for (const pending of ["pending", "activating", "not-completed"] as const) {
      for (const hint of HINTS) {
        expect(
          canonicalPaymentReturnRoute(pending, hint, PURCHASE_ID),
        ).toBeUndefined();
      }
    }
  });

  it("adds a storage-recovered purchase id to the current canonical route", () => {
    expect(
      canonicalPaymentReturnRoute("active", "success", PURCHASE_ID, false),
    ).toBe(`/billing/checkout/success?purchaseId=${PURCHASE_ID}`);
    expect(
      canonicalPaymentReturnRoute("pending", "cancelled", PURCHASE_ID, false),
    ).toBe(`/billing/checkout/cancelled?purchaseId=${PURCHASE_ID}`);
    expect(
      canonicalPaymentReturnRoute("pending", undefined, PURCHASE_ID, false),
    ).toBe(`/billing/checkout/return?purchaseId=${PURCHASE_ID}`);
  });
});

describe("payment-return purchase correlation", () => {
  it("accepts one valid purchase id and rejects missing, empty, malformed, or repeated input", () => {
    expect(parsePaymentReturnPurchaseParameter(PURCHASE_ID)).toEqual({
      kind: "valid",
      purchaseId: PURCHASE_ID,
    });
    expect(parsePaymentReturnPurchaseParameter(undefined)).toEqual({
      kind: "absent",
    });
    expect(parsePaymentReturnPurchaseParameter("")).toEqual({
      kind: "invalid",
    });
    expect(parsePaymentReturnPurchaseParameter("not-an-id")).toEqual({
      kind: "invalid",
    });
    expect(
      parsePaymentReturnPurchaseParameter([PURCHASE_ID, OTHER_PURCHASE_ID]),
    ).toEqual({ kind: "invalid" });
    expect(
      parsePaymentReturnPurchaseParameter([PURCHASE_ID, PURCHASE_ID]),
    ).toEqual({ kind: "invalid" });
  });

  it("uses an explicit URL id without storage and keeps matching metadata only", () => {
    const parameter = parsePaymentReturnPurchaseParameter(PURCHASE_ID);
    expect(
      resolvePaymentReturnPurchase(parameter, null, "Stakeholder"),
    ).toEqual({
      attempt: undefined,
      kind: "resolved",
      purchaseId: PURCHASE_ID,
      source: "url",
    });
    expect(
      resolvePaymentReturnPurchase(parameter, attempt, "Stakeholder"),
    ).toEqual({
      attempt,
      kind: "resolved",
      purchaseId: PURCHASE_ID,
      source: "url",
    });
  });

  it("ignores unrelated or wrong-owner remembered metadata for an explicit URL id", () => {
    const parameter = parsePaymentReturnPurchaseParameter(OTHER_PURCHASE_ID);
    expect(
      resolvePaymentReturnPurchase(parameter, attempt, "Stakeholder"),
    ).toEqual({
      attempt: undefined,
      kind: "resolved",
      purchaseId: OTHER_PURCHASE_ID,
      source: "url",
    });
    expect(
      resolvePaymentReturnPurchase(
        parsePaymentReturnPurchaseParameter(PURCHASE_ID),
        { ...attempt, billingAccountOwnerType: "Tenant" },
        "Stakeholder",
      ),
    ).toEqual({
      attempt: undefined,
      kind: "resolved",
      purchaseId: PURCHASE_ID,
      source: "url",
    });
  });

  it("falls back to a valid remembered purchase only when the URL id is absent", () => {
    const absent = parsePaymentReturnPurchaseParameter(undefined);
    expect(
      resolvePaymentReturnPurchase(absent, undefined, "Stakeholder"),
    ).toEqual({
      kind: "loading",
    });
    expect(
      resolvePaymentReturnPurchase(absent, attempt, "Stakeholder"),
    ).toEqual({
      attempt,
      kind: "resolved",
      purchaseId: PURCHASE_ID,
      source: "storage",
    });
    expect(resolvePaymentReturnPurchase(absent, null, "Stakeholder")).toEqual({
      kind: "missing",
      planId: undefined,
    });
  });

  it("never falls back after an explicit invalid purchase id", () => {
    expect(
      resolvePaymentReturnPurchase({ kind: "invalid" }, attempt, "Stakeholder"),
    ).toEqual({ kind: "invalid" });
  });
});

describe("isAwaitingBackend", () => {
  it("only waits for non-final views", () => {
    expect(isAwaitingBackend("pending")).toBe(true);
    expect(isAwaitingBackend("activating")).toBe(true);
    expect(isAwaitingBackend("not-completed")).toBe(true);
    expect(isAwaitingBackend("active")).toBe(false);
    expect(isAwaitingBackend("cancelled")).toBe(false);
    expect(isAwaitingBackend("failed")).toBe(false);
  });
});

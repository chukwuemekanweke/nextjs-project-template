import { describe, expect, it } from "vitest";
import {
  canTopUp,
  formatWalletAmount,
  formatWalletDateTime,
  parseTopUpAmount,
  selectedTopUpPreset,
  topUpPresetInputText,
  validateTopUpDraft,
  walletPreviewColumns,
  walletStatusBadge,
  walletTransactionsFromResponse,
} from "./wallet-model";
import {
  fixturePreviewRows,
  fixtureTopUp,
  fixtureTransactionsPage,
} from "./wallet-preview.fixtures";

const utc = { timeZone: "UTC" } as const;
/** Intl separates the currency code with a non-breaking space. */
const nb = (text: string) => text.replace(/ /g, " ");

describe("walletTransactionsFromResponse", () => {
  it("copies only contract fields and never invents status, provider or reference", () => {
    const list = walletTransactionsFromResponse(fixtureTransactionsPage);
    expect(list.hasMore).toBe(true);
    expect(list.transactions).toHaveLength(2);
    for (const row of list.transactions) {
      expect(row.status).toBeUndefined();
      expect(row.providerName).toBeUndefined();
      expect(row.reference).toBeUndefined();
    }
    expect(list.transactions[1]).toMatchObject({
      amount: "5000.00",
      currencyCode: "NGN",
      transactionTitle: "Top-up",
    });
    expect(walletPreviewColumns(list.transactions)).toEqual({
      provider: false,
      reference: false,
      status: false,
    });
  });

  it("keeps keys unique across pages and stops without a next cursor", () => {
    const next = walletTransactionsFromResponse(
      { ...fixtureTransactionsPage, nextCursor: null },
      2,
    );
    expect(next.hasMore).toBe(false);
    expect(next.transactions.map((row) => row.id)).toEqual([
      "wallet-transaction-2",
      "wallet-transaction-3",
    ]);
  });
});

describe("status presentation", () => {
  it("labels every status in text and never treats unknown as successful", () => {
    expect(walletStatusBadge("successful")).toEqual({
      label: "Successful",
      tone: "success",
    });
    expect(walletStatusBadge("pending")).toEqual({
      label: "Pending",
      tone: "warning",
    });
    expect(walletStatusBadge("failed")).toEqual({
      label: "Failed",
      tone: "danger",
    });
    expect(walletStatusBadge("unknown")).toEqual({
      label: "Unknown",
      tone: "neutral",
    });
  });

  it("offers preview columns only when rows carry them", () => {
    expect(walletPreviewColumns(fixturePreviewRows)).toEqual({
      provider: true,
      reference: true,
      status: true,
    });
    expect(walletPreviewColumns([])).toEqual({
      provider: false,
      reference: false,
      status: false,
    });
  });
});

describe("formatting", () => {
  it("formats actual amounts with the row currency, never rescaled", () => {
    expect(formatWalletAmount({ amount: 20_000, currencyCode: "NGN" })).toBe(
      nb("NGN 20,000.00"),
    );
    expect(formatWalletAmount({ amount: 1500.5, currencyCode: "NGN" })).toBe(
      nb("NGN 1,500.50"),
    );
    expect(formatWalletAmount({ amount: "10.50", currencyCode: "USD" })).toBe(
      "$10.50",
    );
    expect(
      formatWalletAmount({ amount: 5000, currencyCode: "XOF" }).replace(
        /\s/g,
        " ",
      ),
    ).toBe("F CFA 5,000");
  });

  it("formats valid timestamps and rejects missing or invalid ones", () => {
    expect(formatWalletDateTime("2026-01-24T14:20:00Z", utc)).toBe(
      "Jan 24, 2026, 2:20 PM",
    );
    expect(formatWalletDateTime(undefined)).toBeUndefined();
    expect(formatWalletDateTime("not a date")).toBeUndefined();
  });
});

describe("top-up amount entry", () => {
  const ngn = { currencyCode: "NGN" };

  it("parses grouped amounts into exact actual amounts, never minor units", () => {
    expect(parseTopUpAmount("20,000", ngn)).toEqual({
      amount: "20000",
      ok: true,
      value: 20000,
    });
    expect(parseTopUpAmount("1,500.50", ngn)).toEqual({
      amount: "1500.50",
      ok: true,
      value: 1500.5,
    });
    expect(parseTopUpAmount(" 12.5 ", ngn)).toEqual({
      amount: "12.5",
      ok: true,
      value: 12.5,
    });
    expect(parseTopUpAmount("0.07", ngn)).toEqual({
      amount: "0.07",
      ok: true,
      value: 0.07,
    });
  });

  it("rejects amounts that cannot be sent exactly or whose precision is unknown", () => {
    expect(parseTopUpAmount("90071992547409.93", ngn)).toEqual({
      error: "Enter a smaller amount.",
      ok: false,
    });
    expect(
      parseTopUpAmount("10", { currencyCode: "NGN", decimalPlaces: null }),
    ).toEqual({
      error: "Top-ups are not available in this currency.",
      ok: false,
    });
    expect(parseTopUpAmount("10", { currencyCode: "XYZ" })).toEqual({
      error: "Top-ups are not available in this currency.",
      ok: false,
    });
  });

  it("rejects empty, malformed, zero, negative and over-precise amounts", () => {
    expect(parseTopUpAmount("", ngn)).toEqual({
      error: "Enter an amount.",
      ok: false,
    });
    for (const value of ["abc", "-5", "1e3", "₦5,000", "5.", ".5", "5,00"]) {
      expect(parseTopUpAmount(value, ngn), value).toEqual({
        error: "Enter a valid amount, for example 5,000.",
        ok: false,
      });
    }
    expect(parseTopUpAmount("0.00", ngn)).toEqual({
      error: "Enter an amount greater than zero.",
      ok: false,
    });
    expect(parseTopUpAmount("1.234", ngn)).toEqual({
      error: "Use at most 2 decimal places.",
      ok: false,
    });
    expect(parseTopUpAmount("1.5", { currencyCode: "XOF" })).toEqual({
      error: "Enter a whole amount.",
      ok: false,
    });
  });

  it("applies source limits only when supplied", () => {
    expect(parseTopUpAmount("50", fixtureTopUp)).toEqual({
      error: `The minimum top-up is ${nb("NGN 100.00")}.`,
      ok: false,
    });
    expect(parseTopUpAmount("1,000,001", fixtureTopUp)).toEqual({
      error: `The maximum top-up is ${nb("NGN 1,000,000.00")}.`,
      ok: false,
    });
    expect(parseTopUpAmount("50", ngn).ok).toBe(true);
  });

  it("turns presets into input text and recognises the selected preset", () => {
    expect(topUpPresetInputText(5_000, "NGN")).toBe("5000");
    expect(topUpPresetInputText("12.5", "NGN")).toBe("12.50");
    expect(topUpPresetInputText(5_000, "XOF", 0)).toBe("5000");
    expect(selectedTopUpPreset("5,000", fixtureTopUp)).toBe("5000");
    expect(selectedTopUpPreset("5000.00", fixtureTopUp)).toBe("5000");
    expect(selectedTopUpPreset("5001", fixtureTopUp)).toBeUndefined();
    expect(selectedTopUpPreset("", fixtureTopUp)).toBeUndefined();
  });
});

describe("validateTopUpDraft", () => {
  it("returns a topUp intent with the chosen provider", () => {
    expect(
      validateTopUpDraft(
        { amount: "20,000", providerId: "fixture-provider-b" },
        fixtureTopUp,
      ),
    ).toEqual({
      action: {
        amount: 20000,
        currencyCode: "NGN",
        paymentProviderId: "fixture-provider-b",
        type: "topUp",
      },
      ok: true,
    });
  });

  it("sends the typed decimal amount unmultiplied", () => {
    const result = validateTopUpDraft(
      { amount: "1,500.50", providerId: "fixture-provider-a" },
      fixtureTopUp,
    );
    expect(result.ok && result.action.amount).toBe(1500.5);
    expect(result.ok && JSON.stringify({ amount: result.action.amount })).toBe(
      '{"amount":1500.5}',
    );
  });

  it("requires a listed provider and a valid amount", () => {
    expect(
      validateTopUpDraft({ amount: "", providerId: "unlisted" }, fixtureTopUp),
    ).toEqual({
      amountError: "Enter an amount.",
      ok: false,
      providerError: "Choose how you want to pay.",
    });
    expect(
      validateTopUpDraft(
        { amount: "5000", providerId: "unlisted" },
        fixtureTopUp,
      ),
    ).toEqual({
      amountError: undefined,
      ok: false,
      providerError: "Choose how you want to pay.",
    });
  });

  it("offers top-up only with a configuration and at least one provider", () => {
    expect(canTopUp(fixtureTopUp)).toBe(true);
    expect(canTopUp({ ...fixtureTopUp, providers: [] })).toBe(false);
    expect(canTopUp({ state: "unavailable" })).toBe(false);
  });
});

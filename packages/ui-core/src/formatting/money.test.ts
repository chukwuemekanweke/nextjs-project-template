import { describe, expect, it } from "vitest";
import {
  currencyDisplayDecimalPlaces,
  formatMoney,
  normalizeMoneyAmount,
} from "./money";

// Intl separates ISO codes with a non-breaking space.
const display = (...args: Parameters<typeof formatMoney>) =>
  formatMoney(...args).replace(/\s/g, " ");

describe("actual currency amount formatting", () => {
  it("uses each currency's own display precision", () => {
    expect(currencyDisplayDecimalPlaces("NGN")).toBe(2);
    expect(currencyDisplayDecimalPlaces("XOF")).toBe(0);
    expect(currencyDisplayDecimalPlaces("KWD")).toBe(3);
    expect(currencyDisplayDecimalPlaces("not-a-code")).toBeUndefined();
  });

  it("normalizes numbers and decimal strings exactly", () => {
    expect(normalizeMoneyAmount(1500.5)).toBe("1500.5");
    expect(normalizeMoneyAmount("1500.50")).toBe("1500.5");
    expect(normalizeMoneyAmount("1500.500000000")).toBe("1500.5");
    expect(normalizeMoneyAmount(" 007 ")).toBe("7");
    expect(normalizeMoneyAmount("-0.00")).toBe("0");
    expect(normalizeMoneyAmount("-2.50")).toBe("-2.5");
    expect(normalizeMoneyAmount("9999999999999999999.999999999")).toBe(
      "9999999999999999999.999999999",
    );
    expect(normalizeMoneyAmount(1e21)).toBeUndefined();
    expect(normalizeMoneyAmount(Number.NaN)).toBeUndefined();
    expect(normalizeMoneyAmount("1,500")).toBeUndefined();
    expect(normalizeMoneyAmount("abc")).toBeUndefined();
  });

  it("formats actual amounts without rescaling", () => {
    expect(display(1500.5, "NGN")).toBe("NGN 1,500.50");
    expect(display("1500.50", "NGN")).toBe("NGN 1,500.50");
    expect(display("25.99", "USD")).toBe("$25.99");
    expect(display(1500, "XOF")).toBe("F CFA 1,500");
    expect(display(1500, "XAF")).toBe("FCFA 1,500");
    expect(display(5000, "NGN")).toBe("NGN 5,000.00");
    // Never divided: 150050 is NGN 150,050, not NGN 1,500.50.
    expect(display(150050, "NGN")).toBe("NGN 150,050.00");
  });

  it("formats large decimal strings exactly", () => {
    expect(display("9999999999999999999.99", "USD")).toBe(
      "$9,999,999,999,999,999,999.99",
    );
    expect(display("90071992547409931.25", "NGN")).toBe(
      "NGN 90,071,992,547,409,931.25",
    );
  });

  it("rounds extra fraction digits for display only", () => {
    expect(display("4166.666666667", "NGN")).toBe("NGN 4,166.67");
    expect(display("0.004", "USD")).toBe("$0.00");
  });

  it("uses authoritative decimal places when given", () => {
    expect(display(5000, "XOF", { decimalPlaces: 0 })).toBe("F CFA 5,000");
    expect(display(1500.5, "NGN", { decimalPlaces: 2 })).toBe("NGN 1,500.50");
  });

  it("shows the amount's own digits when precision is unknown", () => {
    expect(display("1500.5", "NGN", { decimalPlaces: null })).toBe(
      "NGN 1,500.5",
    );
    expect(display(1500, "NGN", { decimalPlaces: null })).toBe("NGN 1,500");
  });

  it("falls back to a neutral representation instead of throwing", () => {
    expect(formatMoney(100, "not-a-code")).toBe("100 not-a-code");
    expect(formatMoney("abc", "USD")).toBe("abc USD");
    expect(formatMoney(Number.POSITIVE_INFINITY, "USD")).toBe("Infinity USD");
  });
});

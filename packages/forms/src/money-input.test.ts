import { describe, expect, it } from "vitest";
import {
  compareMoneyAmounts,
  moneyAmountToInput,
  moneyAmountToJsonNumber,
  parseMoneyInput,
  resolveCurrencyDecimalPlaces,
} from "./money-input";

function amount(text: string, currencyCode = "USD") {
  const result = parseMoneyInput(text, currencyCode);
  return result.ok ? result.amount : result.reason;
}

describe("resolveCurrencyDecimalPlaces", () => {
  it("resolves zero-, two- and three-place currencies", () => {
    expect(resolveCurrencyDecimalPlaces("XOF")).toBe(0);
    expect(resolveCurrencyDecimalPlaces("XAF")).toBe(0);
    expect(resolveCurrencyDecimalPlaces("NGN")).toBe(2);
    expect(resolveCurrencyDecimalPlaces("KWD")).toBe(3);
  });

  it("does not guess for unknown or malformed codes", () => {
    expect(resolveCurrencyDecimalPlaces("XYZ")).toBeUndefined();
    expect(resolveCurrencyDecimalPlaces("usd")).toBeUndefined();
    expect(resolveCurrencyDecimalPlaces("NG")).toBeUndefined();
    expect(resolveCurrencyDecimalPlaces("")).toBeUndefined();
  });
});

describe("parseMoneyInput", () => {
  it("returns the actual amount, never minor units", () => {
    expect(parseMoneyInput("1,500.50", "NGN")).toEqual({
      amount: "1500.50",
      decimalPlaces: 2,
      ok: true,
      value: 1500.5,
    });
    expect(JSON.stringify({ amount: amount("1,500.50", "NGN") })).toBe(
      '{"amount":"1500.50"}',
    );
    const parsed = parseMoneyInput("1,500.50", "NGN");
    expect(parsed.ok && JSON.stringify({ price: parsed.value })).toBe(
      '{"price":1500.5}',
    );
  });

  it("accepts plain and correctly grouped amounts", () => {
    expect(amount("5000")).toBe("5000");
    expect(amount("5,000")).toBe("5000");
    expect(amount("1,234,567.89")).toBe("1234567.89");
    expect(amount("  12.5  ")).toBe("12.5");
    expect(amount("0.01")).toBe("0.01");
    expect(amount("007.10")).toBe("7.10");
  });

  it("rejects incorrectly grouped amounts instead of joining digits", () => {
    for (const text of ["1,2", "1,2,3", "5,0,0,0", "12,34", "1,2345", ",100"]) {
      expect(amount(text), text).toBe("grouping");
    }
  });

  it("rejects embedded whitespace, signs, symbols and other separators", () => {
    for (const text of [
      "1 2 3",
      "1 000",
      "+5",
      "$5",
      "5.",
      ".5",
      "1.2.3",
      "1e3",
      "5,000.00.0",
      "1_000",
      "５",
    ]) {
      expect(amount(text), text).toBe("invalidFormat");
    }
  });

  it("reports empty and negative input", () => {
    expect(amount("")).toBe("empty");
    expect(amount("   ")).toBe("empty");
    expect(amount("-5")).toBe("negative");
  });

  it("returns zero as a valid amount for the caller to judge", () => {
    expect(parseMoneyInput("0", "USD")).toMatchObject({
      amount: "0",
      value: 0,
    });
    expect(parseMoneyInput("0.00", "USD")).toMatchObject({
      amount: "0.00",
      value: 0,
    });
  });

  it("rejects excess precision without rounding", () => {
    expect(amount("12.345")).toBe("precision");
    expect(amount("1.5", "XOF")).toBe("precision");
    expect(amount("1500", "XOF")).toBe("1500");
    expect(amount("1.234", "KWD")).toBe("1.234");
    expect(amount("1.2345", "KWD")).toBe("precision");
    expect(amount("0.10", "USD")).toBe("0.10");
  });

  it("rejects currencies whose precision cannot be established", () => {
    expect(amount("10", "XYZ")).toBe("unsupportedCurrency");
    expect(amount("10", "")).toBe("unsupportedCurrency");
    expect(parseMoneyInput("10", "USD", { decimalPlaces: -1 })).toMatchObject({
      ok: false,
      reason: "unsupportedCurrency",
    });
    // Unknown backend precision is never treated as two places.
    expect(parseMoneyInput("10", "NGN", { decimalPlaces: null })).toMatchObject(
      { ok: false, reason: "unsupportedCurrency" },
    );
  });

  it("uses an authoritative precision when supplied", () => {
    expect(
      parseMoneyInput("1.2345", "XYZ", { decimalPlaces: 4 }),
    ).toMatchObject({ amount: "1.2345", ok: true });
    expect(parseMoneyInput("1.5", "NGN", { decimalPlaces: 0 })).toMatchObject({
      ok: false,
      reason: "precision",
    });
  });

  it("enforces a caller maximum exactly", () => {
    expect(
      parseMoneyInput("1000000.00", "NGN", { maximumAmount: 1_000_000 }),
    ).toMatchObject({ ok: true });
    expect(
      parseMoneyInput("1000000.01", "NGN", { maximumAmount: "1000000" }),
    ).toMatchObject({ ok: false, reason: "tooLarge" });
  });

  it("rejects amounts a JSON number cannot carry exactly", () => {
    expect(amount("9,999,999,999,999.99")).toBe("9999999999999.99");
    expect(amount("90071992547409.93")).toBe("tooLarge");
    expect(amount("123456789012345678901.23")).toBe("tooLarge");
  });
});

describe("moneyAmountToJsonNumber", () => {
  it("returns exact numbers and rejects unsafe conversions", () => {
    expect(moneyAmountToJsonNumber("1500.50")).toBe(1500.5);
    expect(moneyAmountToJsonNumber(0)).toBe(0);
    expect(moneyAmountToJsonNumber("9007199254740993")).toBeUndefined();
    expect(moneyAmountToJsonNumber("0.1000000000000000055")).toBeUndefined();
    expect(moneyAmountToJsonNumber("abc")).toBeUndefined();
  });
});

describe("moneyAmountToInput", () => {
  it("produces exact editable text from actual amounts", () => {
    expect(moneyAmountToInput(1500.5, "NGN")).toBe("1500.50");
    expect(moneyAmountToInput("1500.500000000", "NGN")).toBe("1500.50");
    expect(moneyAmountToInput(0.05, "USD")).toBe("0.05");
    expect(moneyAmountToInput(5000, "USD", { omitZeroFraction: true })).toBe(
      "5000",
    );
    expect(moneyAmountToInput(5000, "USD")).toBe("5000.00");
    expect(moneyAmountToInput(1500, "XOF")).toBe("1500");
    expect(moneyAmountToInput("1.234", "KWD")).toBe("1.234");
    expect(moneyAmountToInput("90071992547409.93", "USD")).toBe(
      "90071992547409.93",
    );
  });

  it("rejects negative, malformed, over-precise and unsupported values", () => {
    expect(moneyAmountToInput("-5", "USD")).toBeUndefined();
    expect(moneyAmountToInput("abc", "USD")).toBeUndefined();
    expect(moneyAmountToInput("12.345", "USD")).toBeUndefined();
    expect(moneyAmountToInput(1.5, "XOF")).toBeUndefined();
    expect(moneyAmountToInput(100, "XYZ")).toBeUndefined();
    expect(
      moneyAmountToInput(100, "NGN", { decimalPlaces: null }),
    ).toBeUndefined();
  });

  it("round-trips with parseMoneyInput without rescaling", () => {
    for (const [value, code] of [
      ["1500.5", "NGN"],
      ["1.234", "KWD"],
      ["0", "NGN"],
      ["987654", "XOF"],
      ["9999999999999.99", "USD"],
    ] as const) {
      const text = moneyAmountToInput(value, code);
      expect(text).toBeDefined();
      const parsed = parseMoneyInput(text ?? "", code);
      expect(parsed.ok && compareMoneyAmounts(parsed.amount, value)).toBe(0);
    }
  });
});

describe("compareMoneyAmounts", () => {
  it("compares exactly beyond the safe integer range", () => {
    expect(compareMoneyAmounts("9007199254740993", "9007199254740992")).toBe(1);
    expect(compareMoneyAmounts(5, "5.00")).toBe(0);
    expect(compareMoneyAmounts("4.99", 5)).toBe(-1);
    expect(compareMoneyAmounts("-2.5", "-2.49")).toBe(-1);
    expect(compareMoneyAmounts("abc", 5)).toBeUndefined();
  });
});

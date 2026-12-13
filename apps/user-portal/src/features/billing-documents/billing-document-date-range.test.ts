import { describe, expect, it } from "vitest";
import { parseDocumentDateRange } from "./billing-document-date-range";

describe("parseDocumentDateRange", () => {
  it("preserves an inclusive start and converts the inclusive end to exclusive", () => {
    expect(parseDocumentDateRange("2024-02-29", "2024-03-01")).toEqual({
      issuedFromUtc: "2024-02-29T00:00:00Z",
      issuedToUtc: "2024-03-02T00:00:00.000Z",
    });
  });

  it.each([
    ["invalid-date", null],
    ["2026-02-29", null],
    [null, "2026-04-31"],
    ["2026-1-01", "2026-01-02"],
  ])("rejects malformed or impossible dates", (from, to) => {
    expect(parseDocumentDateRange(from, to).error).toBeDefined();
  });

  it("rejects an inverted range", () => {
    expect(parseDocumentDateRange("2026-12-13", "2026-12-12").error).toBe(
      "The start date must be on or before the end date.",
    );
  });

  it("accepts leap years, same-day ranges and missing bounds", () => {
    expect(
      parseDocumentDateRange("2028-02-29", "2028-02-29").error,
    ).toBeUndefined();
    expect(parseDocumentDateRange(null, null)).toEqual({
      issuedFromUtc: undefined,
      issuedToUtc: undefined,
    });
  });
});

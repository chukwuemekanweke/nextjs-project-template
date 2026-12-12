import { describe, expect, it } from "vitest";
import {
  readActiveUserUrlState,
  serializeActiveUserUrlState,
} from "./active-user-analytics-url";

const now = new Date("2026-12-01T23:30:00-08:00");

describe("active-user analytics URL state", () => {
  it("uses UTC preset days and the latest in-range day deterministically", () => {
    const result = readActiveUserUrlState(new URLSearchParams("range=7d"), now);
    expect(result).toEqual({
      filters: {
        customRange: { end: "2026-12-02", start: "2026-11-03" },
        range: "7d",
        selectedDate: "2026-12-02",
      },
    });
  });

  it("accepts leap-day custom ranges and ignores obsolete page parameters", () => {
    const result = readActiveUserUrlState(
      new URLSearchParams(
        "range=custom&from=2024-02-29&to=2024-03-01&selectedDate=2024-03-02&page=0",
      ),
      now,
    );
    expect(result.filters).toEqual({
      customRange: { end: "2024-03-01", start: "2024-02-29" },
      range: "custom",
      selectedDate: "2024-03-01",
    });
    expect(result.cursor).toBeUndefined();
  });

  it("serializes custom dates and an opaque cursor unchanged", () => {
    expect(
      serializeActiveUserUrlState(
        {
          customRange: { end: "2024-03-01", start: "2024-02-29" },
          range: "custom",
          selectedDate: "2024-02-29",
        },
        "opaque/+ token",
        now,
      ),
    ).toBe(
      "range=custom&from=2024-02-29&to=2024-03-01&selectedDate=2024-02-29&cursor=opaque%2F%2B+token",
    );
  });
});

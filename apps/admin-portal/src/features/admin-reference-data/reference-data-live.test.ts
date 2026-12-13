import { ApiError } from "@template/api-client";
import { describe, expect, it, vi } from "vitest";
import {
  cataloguePage,
  catalogueState,
  parseReferenceDataCategory,
  parseReferenceDataPage,
} from "./reference-data-live";

const rows = Array.from({ length: 25 }, (_, index) => ({
  code: `C${index}`,
  id: `id-${index}`,
  name: index === 24 ? "Français" : `Country ${index}`,
}));

describe("live reference data", () => {
  it("parses URL state safely", () => {
    expect(parseReferenceDataCategory("languages")).toBe("languages");
    expect(parseReferenceDataCategory("unknown")).toBe("countries");
    expect(parseReferenceDataPage("2")).toBe(2);
    expect(parseReferenceDataPage("0")).toBe(1);
  });

  it("searches international text, paginates locally and clamps stale pages", () => {
    expect(cataloguePage(rows, "français", 3)).toMatchObject({
      page: 1,
      rows: [{ id: "id-24" }],
      totalItems: 1,
      totalPages: 1,
    });
    expect(cataloguePage(rows, "", 2)).toMatchObject({
      page: 2,
      totalItems: 25,
      totalPages: 2,
    });
  });

  it("distinguishes loading, empty, error and forbidden reads", () => {
    const map = (row: (typeof rows)[number]) => row;
    const refetch = vi.fn();
    expect(
      catalogueState({ error: null, isPending: true, refetch }, map, "", 1),
    ).toEqual({ state: "loading" });
    expect(
      catalogueState(
        { data: [], error: null, isPending: false, refetch },
        map,
        "",
        1,
      ),
    ).toMatchObject({ rows: [], state: "ready", totalItems: 0 });
    expect(
      catalogueState(
        {
          error: new ApiError({
            kind: "forbidden",
            safeMessage: "Forbidden",
            status: 403,
          }),
          isPending: false,
          refetch,
        },
        map,
        "",
        1,
      ),
    ).toMatchObject({ state: "forbidden" });
    expect(
      catalogueState(
        {
          error: new Error("offline"),
          isPending: false,
          refetch,
        },
        map,
        "",
        1,
      ),
    ).toMatchObject({ state: "error" });
  });
});

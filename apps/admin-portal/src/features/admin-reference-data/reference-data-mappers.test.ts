import { describe, expect, it } from "vitest";
import { mapCountry, mapCurrency, mapLanguage } from "./reference-data-mappers";

describe("reference data mappers", () => {
  it("keeps nullable country fields and does not invent status or currency", () => {
    expect(
      mapCountry({
        callingCode: null,
        countryId: "country-1",
        flagUrl: "",
        name: "Example",
        shortCode: "EX",
      }),
    ).toEqual({
      code: "EX",
      dialCode: null,
      flagUrl: null,
      id: "country-1",
      name: "Example",
    });
  });

  it("keeps the language code and international native name", () => {
    expect(
      mapLanguage({ code: "fr", name: "French", nativeName: "Français" }),
    ).toEqual({
      code: "fr",
      id: "fr",
      name: "French",
      nativeName: "Français",
    });
  });

  it.each([
    ["zero precision", 0, true, "Active"],
    ["unknown precision", null, false, "Inactive"],
  ] as const)(
    "keeps %s and backend activation",
    (_, precision, active, status) => {
      expect(
        mapCurrency({
          currencyCode: "XOF",
          currencyId: "currency-1",
          decimalPlaces: precision,
          isActive: active,
          name: "CFA franc",
        }),
      ).toMatchObject({ decimalPlaces: precision, status });
    },
  );
});

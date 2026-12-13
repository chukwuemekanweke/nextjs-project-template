import { ApiError } from "@template/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCountries: vi.fn(),
  getCurrencies: vi.fn(),
  getLanguages: vi.fn(),
}));

vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: vi.fn(async () => ({
    referenceData: mocks,
  })),
}));

import { GET as getCountries } from "./countries/route";
import { GET as getCurrencies } from "./currencies/route";
import { GET as getLanguages } from "./languages/route";

const routes = [
  ["countries", getCountries, mocks.getCountries],
  ["currencies", getCurrencies, mocks.getCurrencies],
  ["languages", getLanguages, mocks.getLanguages],
] as const;

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

describe("reference data BFF routes", () => {
  it.each(routes)(
    "returns an authenticated %s catalogue",
    async (_, GET, read) => {
      read.mockResolvedValue([{ id: "value" }]);

      const response = await GET();

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual([{ id: "value" }]);
    },
  );

  it("keeps an empty successful catalogue distinct from failure", async () => {
    mocks.getLanguages.mockResolvedValue([]);

    const response = await getLanguages();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual([]);
  });

  it.each([
    ["unauthorized", 401, "authentication_required"],
    ["forbidden", 403, "insufficient_permission"],
    ["upstream failure", 503, "service_unavailable"],
  ] as const)("preserves an %s response", async (_, status, code) => {
    mocks.getCurrencies.mockRejectedValue(
      new ApiError({
        code,
        kind:
          status === 401
            ? "unauthorized"
            : status === 403
              ? "forbidden"
              : "server",
        safeMessage: "Request failed",
        status,
      }),
    );

    const response = await getCurrencies();

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ code, status });
  });
});

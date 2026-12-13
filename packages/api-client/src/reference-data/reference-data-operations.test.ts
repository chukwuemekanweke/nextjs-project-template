import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createApiClient } from "../api-client";
import { ApiError } from "../client";
import { referenceDataOperations } from "./contracts";
import { getLanguages } from "./operations";

const base = "http://api.test";
const server = setupServer();
const client = () => createApiClient({ baseUrl: base });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const currencies = [
  {
    currencyCode: "NGN",
    currencyId: "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10",
    isActive: true,
    decimalPlaces: 2,
    name: "Naira",
  },
  {
    currencyCode: "XYZ",
    currencyId: "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
    isActive: false,
    decimalPlaces: null,
    name: "Example",
  },
];

describe("reference data operations", () => {
  it("lists supported languages from the language endpoint", async () => {
    const languages = [
      { code: "en", name: "English", nativeName: "English" },
      { code: "fr", name: "French", nativeName: "Français" },
    ];
    expect(referenceDataOperations.getLanguages).toEqual({
      method: "GET",
      path: "/api/v1/reference-data/languages",
    });
    server.use(
      http.get(`${base}/api/v1/reference-data/languages`, () =>
        HttpResponse.json(languages),
      ),
    );

    await expect(client().referenceData.getLanguages()).resolves.toEqual(
      languages,
    );
  });

  it("forwards cancellation to the language operation", async () => {
    const request = vi.fn().mockResolvedValue([]);
    const signal = new AbortController().signal;

    await getLanguages({ request } as never, { signal });

    expect(request).toHaveBeenCalledWith({
      method: "GET",
      path: "/api/v1/reference-data/languages",
      signal,
    });
  });

  it("lists recognized currencies with their decimal places", async () => {
    expect(referenceDataOperations.getCurrencies).toEqual({
      method: "GET",
      path: "/api/v1/reference-data/currencies",
    });
    server.use(
      http.get(`${base}/api/v1/reference-data/currencies`, () =>
        HttpResponse.json(currencies),
      ),
    );

    await expect(client().referenceData.getCurrencies()).resolves.toEqual(
      currencies,
    );
  });

  it("surfaces an inactive session as a forbidden problem", async () => {
    server.use(
      http.get(`${base}/api/v1/reference-data/currencies`, () =>
        HttpResponse.json(
          {
            code: "session_inactive",
            correlationId: "0HN8KQ3M2J1VB:00000001",
            flowId: "019a8ef81b217c82b939d15c10773f13",
            status: 403,
            title: "Forbidden",
          },
          {
            headers: { "Content-Type": "application/problem+json" },
            status: 403,
          },
        ),
      ),
    );

    const error = await client()
      .referenceData.getCurrencies()
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: "session_inactive",
      correlationId: "0HN8KQ3M2J1VB:00000001",
      kind: "forbidden",
      status: 403,
    });
  });
});

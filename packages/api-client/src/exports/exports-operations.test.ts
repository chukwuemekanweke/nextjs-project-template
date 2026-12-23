import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("exports operations", () => {
  it("reads owner-visible export status by encoded id", async () => {
    const exportId = "01900000-0000-7000-8000-000000000001";
    server.use(
      http.get(`http://api.test/api/v1/exports/${exportId}`, () =>
        HttpResponse.json({
          exportId,
          exportType: "AdministrativeAudit",
          status: "Completed",
        }),
      ),
    );
    await expect(
      createApiClient({ baseUrl: "http://api.test" }).exports.get({ exportId }),
    ).resolves.toMatchObject({ exportId, status: "Completed" });
  });
});

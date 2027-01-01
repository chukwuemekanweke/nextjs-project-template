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

const id = "019abc00-0000-7000-8000-000000000099",
  key = "019abc00-0000-7000-8000-000000000098";
it.each([
  [200, { exportId: id, status: "Pending" }],
  [202, { status: "Pending" }],
  [202, { exportId: id, status: 2 }],
] as const)("rejects invalid acceptance %s %j", async (status, body) => {
  const api = createApiClient({
    baseUrl: "http://api.test",
    fetch: async () => Response.json(body, { status }),
  });
  await expect(
    api.financialDocuments.requestInvoicePdf({ invoiceId: id }, key),
  ).rejects.toMatchObject({ status: 502, code: "invalid_response" });
});
it("cancels an unexpected PDF without buffering it", async () => {
  let cancelled = false;
  const api = createApiClient({
    baseUrl: "http://api.test",
    fetch: async () =>
      new Response(
        new ReadableStream({
          cancel() {
            cancelled = true;
          },
        }),
        { headers: { "Content-Type": "application/pdf" } },
      ),
  });
  await expect(
    api.adminFinancialDocuments.requestReceiptPdf({ receiptId: id }, key),
  ).rejects.toMatchObject({ status: 502 });
  expect(cancelled).toBe(true);
});
it.each(["InvoicePdf", "ReceiptPdf", "Future"])(
  "retains %s and new statuses",
  async (exportType) => {
    const api = createApiClient({
      baseUrl: "http://api.test",
      fetch: async () =>
        Response.json({ exportId: id, exportType, status: "Future" }),
    });
    await expect(api.exports.get({ exportId: id })).resolves.toMatchObject({
      exportType,
      status: "Future",
    });
  },
);

it.each([
  undefined,
  null,
  "",
  " ",
  "x".repeat(65),
  "<b>error</b>",
  "/storage/file",
  { message: "internal" },
  123,
])("drops invalid optional failure codes (%j)", async (failureCode) => {
  const api = createApiClient({
    baseUrl: "http://api.test",
    fetch: async () =>
      Response.json({
        exportId: id,
        exportType: "AdministrativeAudit",
        status: "Failed",
        failureCode,
      }),
  });
  await expect(api.exports.get({ exportId: id })).resolves.toMatchObject({
    status: "Failed",
    failureCode: null,
  });
});

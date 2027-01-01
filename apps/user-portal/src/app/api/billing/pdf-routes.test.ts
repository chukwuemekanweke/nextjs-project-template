import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  accessToken: "admin-access-token" as string | undefined,
}));
vi.mock("@/config/server-env", () => ({
  serverEnv: {
    API_BASE_URL: "http://backend.test",
    APP_ENVIRONMENT: "test",
    TENANT_ID: "1203d9d1-2a6b-48ef-9cc1-e561a23aff72",
  },
}));
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: () => (state.accessToken ? { value: state.accessToken } : undefined),
    }),
  headers: () => Promise.resolve(new Headers()),
}));

import { POST as invoice } from "./invoices/[invoiceId]/export/route";
import { POST as receipt } from "./receipts/[receiptId]/export/route";
import { GET as download } from "../exports/[exportId]/download/route";
import { GET as status } from "../exports/[exportId]/route";
const id = "019abc00-0000-7000-8000-000000000099",
  key = "019abc00-0000-7000-8000-000000000098";
const ctx = {
  params: Promise.resolve({ invoiceId: id, receiptId: id, exportId: id }),
};
const post = (value = key, origin = "https://portal.test") =>
  new Request("https://portal.test", {
    method: "POST",
    headers: {
      "Idempotency-Key": value,
      origin,
      "X-Tenant-Id": "override",
      "X-Requester": "other",
    },
    body: "ignored",
  });
const sent: Request[] = [];
const backend = vi.fn<typeof fetch>();
beforeEach(() => {
  state.accessToken = "session";
  sent.length = 0;
  backend.mockReset();
  vi.stubGlobal("fetch", backend);
});
afterEach(() => vi.unstubAllGlobals());
describe("PDF export routes", () => {
  it.each([
    ["invoices", invoice],
    ["receipts", receipt],
  ] as const)("forwards only trusted %s inputs", async (kind, submit) => {
    backend.mockImplementation(async (input, init) => {
      const req = new Request(input, init);
      sent.push(req);
      return req.method === "GET"
        ? Response.json({ id, source: "SubscriptionRenewal" })
        : Response.json(
            { exportId: id, status: "Processing" },
            { status: 202 },
          );
    });
    const response = await submit(post(), ctx);
    expect(response.status).toBe(202);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    const req = sent.at(-1)!;
    expect(req.url).toBe(
      "http://backend.test/api/v1/" + kind + "/" + id + "/export",
    );
    expect(req.method).toBe("POST");
    expect(req.headers.get("X-Tenant-Id")).toBe(
      "1203d9d1-2a6b-48ef-9cc1-e561a23aff72",
    );
    expect(req.headers.get("X-Requester")).toBeNull();
    expect(req.headers.get("Idempotency-Key")).toBe(key);
    expect(req.body).toBeNull();
  });
  it("rejects invalid identifiers, cross-origin calls and missing sessions locally", async () => {
    for (const value of ["", "bad", "00000000-0000-0000-0000-000000000000"])
      expect((await invoice(post(value), ctx)).status).toBe(400);
    expect(
      (await invoice(new Request("https://portal.test"), ctx)).status,
    ).toBe(400);
    expect(
      (await invoice(post(), { params: Promise.resolve({ invoiceId: "bad" }) }))
        .status,
    ).toBe(404);
    expect((await receipt(post(key, "https://other.test"), ctx)).status).toBe(
      403,
    );
    state.accessToken = undefined;
    expect((await invoice(post(), ctx)).status).toBe(401);
    expect(backend).not.toHaveBeenCalled();
  });
  it.each([403, 409, 422, 429])(
    "preserves %s and retry metadata",
    async (status) => {
      backend.mockResolvedValue(
        Response.json(
          { code: "export_forbidden" },
          {
            status,
            headers: {
              "Retry-After": "30",
              "Content-Type": "application/problem+json",
            },
          },
        ),
      );
      const result = await invoice(post(), ctx);
      expect(result.status).toBe(status);
      expect(result.headers.get("Retry-After")).toBe("30");
      expect(await result.json()).toMatchObject({ code: "export_forbidden" });
    },
  );
  it.each(["WalletTopUp", "Future"])(
    "blocks %s receipt exports before POST",
    async (source) => {
      backend.mockResolvedValue(Response.json({ id, source }));
      expect((await receipt(post(), ctx)).status).toBe(404);
      expect(backend).toHaveBeenCalledTimes(1);
    },
  );
  it.each(["AdministrativeAudit", "Future"])(
    "rejects %s even on direct download",
    async (exportType) => {
      backend.mockImplementation(async () =>
        Response.json({ exportId: id, exportType, status: "Completed" }),
      );
      for (const get of [download, status])
        expect(
          (await get(new Request("https://portal.test"), ctx)).status,
        ).toBe(404);
      expect(backend).toHaveBeenCalledTimes(2);
    },
  );
  it("rechecks status and refuses a credential-bearing redirect", async () => {
    backend
      .mockResolvedValueOnce(
        Response.json({
          exportId: id,
          exportType: "InvoicePdf",
          status: "Completed",
        }),
      )
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { Location: "https://someone@private.test/file" },
        }),
      );
    expect(
      (await download(new Request("https://portal.test"), ctx)).status,
    ).toBe(502);
    expect(backend).toHaveBeenCalledTimes(2);
  });
});

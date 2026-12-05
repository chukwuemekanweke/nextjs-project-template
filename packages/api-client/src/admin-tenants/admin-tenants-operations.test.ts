import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import { adminTenantsOperations } from "./contracts";

const base = "http://api.test";
const tenants = `${base}/api/v1/admin/tenants`;
const server = setupServer();
const client = () => createApiClient({ baseUrl: base });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("admin tenant directory", () => {
  it("reads the verified GET endpoint", () => {
    expect(adminTenantsOperations.list).toEqual({
      method: "GET",
      path: "/api/v1/admin/tenants",
    });
  });

  it("sends search, cursor and limit with backend names", async () => {
    let url: URL | undefined;
    const page = {
      items: [{ id: "7d0f1c2b-3a4e-4f5a-8b6c-9d0e1f2a3b4c", name: "Acme" }],
      nextCursor: "next",
    };
    server.use(
      http.get(tenants, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json(page);
      }),
    );
    await expect(
      client().adminTenants.list({ cursor: "abc=", limit: 20, search: "ac" }),
    ).resolves.toEqual(page);
    expect(Object.fromEntries(url?.searchParams ?? [])).toEqual({
      Cursor: "abc=",
      Limit: "20",
      Search: "ac",
    });
  });

  it("omits unset parameters", async () => {
    let url: URL | undefined;
    server.use(
      http.get(tenants, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    await client().adminTenants.list();
    expect(url?.search).toBe("");
  });

  it("normalizes a missing subscriptions.allocate permission", async () => {
    server.use(
      http.get(tenants, () => new HttpResponse(null, { status: 403 })),
    );
    await expect(client().adminTenants.list()).rejects.toMatchObject({
      kind: "forbidden",
      status: 403,
    });
  });
});

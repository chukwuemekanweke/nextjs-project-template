import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  type: "AdministrativeAudit",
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

vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: async () => ({
    exports: {
      get: async () => ({
        exportType: state.type,
        status: "Completed",
      }),
    },
  }),
}));
import { GET } from "./route";

const exportId = "019abc00-0000-7000-8000-000000000099";
let sent: Request[] = [];

beforeEach(() => {
  state.accessToken = "admin-access-token";
  state.type = "AdministrativeAudit";
  sent = [];
});
afterEach(() => vi.unstubAllGlobals());

describe("GET export download (BFF)", () => {
  it("turns the authenticated backend redirect into a no-store browser redirect", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        sent.push(new Request(input, init));
        return new Response(null, {
          headers: { Location: "https://private-storage.test/signed" },
          status: 302,
        });
      }),
    );
    const response = await GET(new Request("https://admin.test"), {
      params: Promise.resolve({ exportId }),
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "https://private-storage.test/signed",
    );
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(sent[0]!.headers.get("authorization")).toBe(
      "Bearer admin-access-token",
    );
    expect(sent[0]!.redirect).toBe("manual");
    expect(await response.text()).not.toContain("admin-access-token");
  });

  it("rejects unsupported types before requesting a redirect", async () => {
    state.type = "Future";
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const response = await GET(new Request("https://admin.test"), {
      params: Promise.resolve({ exportId }),
    });
    expect(response.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not call the backend without a session", async () => {
    state.accessToken = undefined;
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const response = await GET(new Request("https://admin.test"), {
      params: Promise.resolve({ exportId }),
    });
    expect(response.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns a short-lived destination to an application request without following it", async () => {
    const location = "https://private-storage.test/export?signature=fixture";
    const fetch = vi.fn(
      async () =>
        new Response(null, {
          headers: { Location: location },
          status: 302,
        }),
    );
    vi.stubGlobal("fetch", fetch);
    const response = await GET(
      new Request("https://admin.test", {
        headers: { Accept: "application/json" },
      }),
      { params: Promise.resolve({ exportId }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store, private");
    expect(await response.json()).toEqual({ location });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("rejects a non-HTTPS download destination", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(null, {
            headers: { Location: "javascript:alert(1)" },
            status: 302,
          }),
      ),
    );
    const response = await GET(new Request("https://admin.test"), {
      params: Promise.resolve({ exportId }),
    });
    expect(response.status).toBe(502);
    expect(response.headers.get("location")).toBeNull();
  });

  it("preserves Retry-After from a backend problem response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { code: "rate_limited", status: 429, title: "Too many requests" },
          {
            headers: {
              "Content-Type": "application/problem+json",
              "Retry-After": "30",
            },
            status: 429,
          },
        ),
      ),
    );
    const response = await GET(new Request("https://admin.test"), {
      params: Promise.resolve({ exportId }),
    });
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("30");
    expect(response.headers.get("cache-control")).toBe("no-store, private");
  });
});

it("discards unexpected file responses without reading the file", async () => {
  const cancel = vi.fn();
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response(new ReadableStream({ cancel }), {
        headers: { "content-type": "application/pdf" },
      }),
  );
  const result = await GET(new Request("https://admin.test"), {
    params: Promise.resolve({ exportId }),
  });
  expect(result.status).toBe(502);
  expect(cancel).toHaveBeenCalledOnce();
});

import { afterEach, expect, it, vi } from "vitest";
import { cookies, headers } from "next/headers";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "@/lib/session-cookies";
import { POST } from "./route";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("@/config/server-env", () => ({
  serverEnv: {
    API_BASE_URL: "https://backend.example.test",
    TENANT_ID: "server-tenant",
  },
}));

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["192.0.2.1, 203.0.113.42", "203.0.113.42", 202],
  [undefined, null, 202],
  ["192.0.2.1, malformed", null, 400],
] as const)(
  "forwards registration with proxy chain %s",
  async (chain, expectedIp, status) => {
    const payload = {
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.test",
      countryId: "country-id",
      password: "TestOnly1!",
      confirmPassword: "TestOnly1!",
    };
    const metadata = {
      "x-flow-id": "registration:step_2",
      "x-correlation-id": "registration-1",
      traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
      "user-agent": "Test browser",
    };
    const incoming = new Headers({
      ...metadata,
      "x-tenant-id": "browser-tenant",
      authorization: "Bearer browser-token",
      cookie: `${ACCESS_TOKEN_COOKIE}=access; ${REFRESH_TOKEN_COOKIE}=refresh`,
    });
    if (chain) incoming.set("x-forwarded-for", chain);
    vi.mocked(headers).mockResolvedValue(
      incoming as Awaited<ReturnType<typeof headers>>,
    );
    vi.mocked(cookies).mockResolvedValue({
      get: (name: string) => ({ name, value: "session-token" }),
    } as unknown as Awaited<ReturnType<typeof cookies>>);
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      status === 202
        ? Response.json(
            {
              email: payload.email,
              message: "Accepted",
              retryAtUtc: "2026-12-28T16:00:00Z",
            },
            { status },
          )
        : Response.json(
            {
              code: "validation_failed",
              status,
              errors: { Email: ["Invalid"] },
            },
            {
              status,
              headers: { "content-type": "application/problem+json" },
            },
          ),
    );
    vi.stubGlobal("fetch", fetch);
    const response = await POST(
      new Request("https://portal.example.test/api/auth/registrations", {
        method: "POST",
        headers: incoming,
        body: JSON.stringify(payload),
      }),
    );
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe(
      "https://backend.example.test/api/v1/authentication/registrations",
    );
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(payload);
    const upstream = new Headers(init?.headers);
    expect(upstream.get("x-tenant-id")).toBe("server-tenant");
    expect(upstream.get("x-forwarded-for")).toBe(expectedIp);
    for (const [key, value] of Object.entries(metadata))
      expect(upstream.get(key)).toBe(value);
    expect(upstream.has("authorization")).toBe(false);
    expect(upstream.has("cookie")).toBe(false);
    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.has("set-cookie")).toBe(false);
  },
);

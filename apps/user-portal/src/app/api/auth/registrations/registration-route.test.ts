import { ApiError } from "@template/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  client: { kind: "anonymous-server-client" },
  createAppServerApiClient: vi.fn(),
  signUp: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: (options: unknown) => {
    mocks.createAppServerApiClient(options);
    return Promise.resolve(mocks.client);
  },
}));
vi.mock("@template/api-client/authentication", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@template/api-client/authentication")
  >()),
  signUp: mocks.signUp,
}));

import { POST } from "./route";

const registration = {
  confirmPassword: "Synthetic#Pass1",
  countryId: "0f744f4d-b9ab-4588-93b2-ae8b74100f7d",
  email: "new-user@example.test",
  firstName: "Ada",
  lastName: "Lovelace",
  password: "Synthetic#Pass1",
};

function post(body: unknown) {
  return new Request("http://portal.test/api/auth/registrations", {
    body: typeof body === "string" ? body : JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      "x-tenant-id": "browser-controlled-tenant",
    },
    method: "POST",
  });
}

function expectPrivate(response: Response) {
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("set-cookie")).toBeNull();
}

function backendError(
  status: number,
  options: Partial<ConstructorParameters<typeof ApiError>[0]> = {},
) {
  return new ApiError({
    kind: status === 429 ? "rate-limited" : "validation",
    safeMessage: "Backend safe message.",
    status,
    ...options,
  });
}

const registrationProblems: ReadonlyArray<{
  name: string;
  options: Partial<ConstructorParameters<typeof ApiError>[0]>;
  status: number;
}> = [
  {
    name: "field validation",
    status: 400,
    options: {
      code: "validation_failed",
      validationErrors: { Email: ["Enter a valid email address."] },
    },
  },
  {
    name: "duplicate email",
    status: 409,
    options: { code: "email_already_exists" },
  },
  {
    name: "country validation",
    status: 400,
    options: {
      code: "validation_failed",
      validationErrors: { CountryId: ["Select a valid country."] },
    },
  },
];

afterEach(() => {
  vi.clearAllMocks();
});

describe("registration BFF", () => {
  it("forwards the exact registration contract and preserves the accepted response", async () => {
    const accepted = {
      email: registration.email,
      message: "Confirmation sent.",
      retryAtUtc: "2026-12-28T16:00:00Z",
    };
    mocks.signUp.mockResolvedValue(accepted);

    const response = await POST(post(registration));

    expect(mocks.createAppServerApiClient).toHaveBeenCalledWith({
      authenticated: false,
    });
    expect(mocks.signUp).toHaveBeenCalledWith(mocks.client, registration);
    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toEqual(accepted);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it.each(registrationProblems)(
    "preserves backend $name problems",
    async ({ options, status }) => {
      mocks.signUp.mockRejectedValue(backendError(status, options));

      const response = await POST(post(registration));
      const payload = await response.json();

      expect(response.status).toBe(status);
      expectPrivate(response);
      expect(payload).toMatchObject({ code: options.code });
      if (options.validationErrors) {
        expect(payload).toMatchObject({ errors: options.validationErrors });
      }
      expect(response.headers.get("set-cookie")).toBeNull();
    },
  );

  it("preserves rate-limit status and retry metadata", async () => {
    const ids = {
      correlationId: "0HN8KQ3M2J1VB:00000001",
      flowId: "registration:step_2",
      traceId: "4bf92f3577b34da6a3ce929d0e0e4736",
    };
    mocks.signUp.mockRejectedValue(
      backendError(429, {
        code: "rate_limited",
        ...ids,
        retryAfter: "120",
      }),
    );

    const response = await POST(post(registration));

    expect(response.status).toBe(429);
    expectPrivate(response);
    expect(response.headers.get("x-flow-id")).toBe(ids.flowId);
    expect(response.headers.get("retry-after")).toBe("120");
    await expect(response.json()).resolves.toMatchObject({
      code: "rate_limited",
      status: 429,
      ...ids,
    });
  });

  it("sanitizes unexpected application failures", async () => {
    mocks.signUp.mockRejectedValueOnce(new Error("backend stack secret"));
    const backendFailure = await POST(post(registration));
    expect(backendFailure.status).toBe(500);
    expectPrivate(backendFailure);
    expect(await backendFailure.text()).not.toContain("stack secret");

    expect(mocks.signUp).toHaveBeenCalledTimes(1);
  });

  it.each(["network", "timeout"] as const)(
    "normalizes %s failures",
    async (kind) => {
      mocks.signUp.mockRejectedValue(
        new ApiError({ kind, safeMessage: "Unavailable" }),
      );
      const response = await POST(post(registration));
      expect(response.status).toBe(503);
      expectPrivate(response);
    },
  );

  it.each(["not json", "null", "[]", '"text"', "42", "false"])(
    "rejects %s before creating a client",
    async (body) => {
      const response = await POST(post(body));
      expect(response.status).toBe(400);
      expectPrivate(response);
      expect(response.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      await expect(response.json()).resolves.toMatchObject({
        code: "validation_failed",
        title: body === "not json" ? "Invalid JSON" : "Expected a JSON object",
      });
      expect(mocks.createAppServerApiClient).not.toHaveBeenCalled();
      expect(mocks.signUp).not.toHaveBeenCalled();
    },
  );

  it("does not forward browser tenant headers or create a session", async () => {
    mocks.signUp.mockResolvedValue({
      email: registration.email,
      message: "Confirmation sent.",
      retryAtUtc: "2026-12-28T16:00:00Z",
    });

    const response = await POST(post(registration));

    expect(mocks.createAppServerApiClient).toHaveBeenCalledWith({
      authenticated: false,
    });
    expect(mocks.signUp.mock.calls[0]).toHaveLength(2);
    expect(JSON.stringify(mocks.signUp.mock.calls[0])).not.toContain(
      "browser-controlled-tenant",
    );
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});

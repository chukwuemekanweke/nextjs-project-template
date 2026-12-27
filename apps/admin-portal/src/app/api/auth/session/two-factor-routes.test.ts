import { ApiError } from "@template/api-client";
import { createBrowserSessionLifecycleCoordinator } from "@template/api-client/browser";
import { NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  challengeCookie: undefined as string | undefined,
  completeTwoFactorChallenge: vi.fn(),
  rejectUnauthorizedAdminSession: vi.fn(),
  signIn: vi.fn(),
  signInWithGoogle: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) =>
        name === "__Host-admin-two-factor-challenge" && mocks.challengeCookie
          ? { value: mocks.challengeCookie }
          : undefined,
    }),
  headers: () => Promise.resolve(new Headers()),
}));
vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: () => Promise.resolve({}),
}));
vi.mock("@/lib/admin-session-authorization", () => ({
  rejectUnauthorizedAdminSession: mocks.rejectUnauthorizedAdminSession,
}));
vi.mock("@template/api-client/authentication", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@template/api-client/authentication")
  >()),
  completeTwoFactorChallenge: mocks.completeTwoFactorChallenge,
  signIn: mocks.signIn,
  signInWithGoogle: mocks.signInWithGoogle,
}));

import { POST as googleSignIn } from "./google/route";
import { POST as passwordSignIn } from "./route";
import {
  DELETE as cancelTwoFactor,
  POST as completeTwoFactor,
} from "./two-factor/route";

const session = {
  accessToken: "access-secret",
  expiresAtUtc: "2099-09-25T11:00:00Z",
  outcome: "authenticated" as const,
  refreshToken: "refresh-secret",
  refreshTokenExpiresAtUtc: "2099-10-25T11:00:00Z",
  tokenType: "Bearer",
};

const challenge = {
  challenge: "opaque-challenge",
  challengeExpiresAtUtc: "2099-09-25T10:05:00Z",
  outcome: "two_factor_required" as const,
};

function storedChallenge(expiresAtUtc = challenge.challengeExpiresAtUtc) {
  return Buffer.from(
    JSON.stringify({ challenge: challenge.challenge, expiresAtUtc }),
  ).toString("base64url");
}

const post = (path: string, body: unknown) =>
  new Request(`http://admin.test${path}`, {
    body: JSON.stringify(body),
    method: "POST",
  });

afterEach(() => {
  vi.clearAllMocks();
  mocks.challengeCookie = undefined;
});

it("preserves the new password challenge when logout queues behind sign-in", async () => {
  const storage = new Map<string, string>();
  let tail = Promise.resolve();
  const environment = {
    randomId: () => crypto.randomUUID(),
    read: (key: string) => storage.get(key) ?? null,
    write: (key: string, value: string) => storage.set(key, value),
    locks: {
      request<T>(_key: string, operation: () => Promise<T>) {
        const result = tail.then(operation);
        tail = result.then(
          () => undefined,
          () => undefined,
        );
        return result;
      },
    },
  };
  const login = createBrowserSessionLifecycleCoordinator("admin", environment);
  const old = createBrowserSessionLifecycleCoordinator("admin", environment);
  const previous = old.snapshot();
  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }
  const started = deferred<void>();
  const pending = deferred<typeof challenge>();
  mocks.signIn.mockImplementationOnce(() => {
    started.resolve();
    return pending.promise;
  });
  const password = login.authenticate(async () => {
    const response = await passwordSignIn(
      new Request("https://portal.test/api/auth/session", {
        method: "POST",
        body: JSON.stringify({ email: "test@example.test", password: "test" }),
      }),
    );
    expect(await response.json()).toMatchObject({
      status: "two_factor_required",
    });
    mocks.challengeCookie = response.headers
      .getSetCookie()
      .find((value) => value.startsWith("__Host-admin-two-factor-challenge="))
      ?.split(";")[0]
      ?.split("=")[1];
    login.protectContinuation();
  });
  await started.promise;
  old.beginTermination(previous);
  const logout = vi.fn(async () => {
    mocks.challengeCookie = undefined;
    return undefined;
  });
  const queued = old.coordinateLogout(previous, logout);
  pending.resolve(challenge);
  await password;
  expect(await queued).toEqual({
    localCleanup: "confirmed",
    backendRevocation: "unconfirmed",
  });
  expect(logout).not.toHaveBeenCalled();
  expect(mocks.challengeCookie).toBeTruthy();
  mocks.completeTwoFactorChallenge.mockResolvedValue(session);
  await login.authenticate(async () => {
    const response = await completeTwoFactor(
      new Request("https://portal.test/api/auth/session/two-factor", {
        method: "POST",
        body: JSON.stringify({
          code: "123456",
          verificationMethod: "authenticator",
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain(
      "__Host-admin-session=",
    );
    login.beginNewLifecycle();
  });
  expect(login.isCurrent(login.snapshot())).toBe(true);
  expect(login.owns(previous)).toBe(false);
});

describe("admin two-factor sign-in BFF", () => {
  it("stores a password-step challenge without session tokens or exposing it", async () => {
    mocks.signIn.mockResolvedValue(challenge);
    const response = await passwordSignIn(
      post("/api/auth/session", { email: "a@example.com", password: "x" }),
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload).toEqual({
      expiresAtUtc: challenge.challengeExpiresAtUtc,
      status: "two_factor_required",
    });
    expect(JSON.stringify(payload)).not.toContain("opaque-challenge");
    const cookies = response.headers.get("set-cookie") ?? "";
    expect(cookies).toContain("__Host-admin-two-factor-challenge=");
    expect(cookies).toMatch(/HttpOnly/i);
    expect(cookies).not.toContain("access-secret");
    expect(mocks.rejectUnauthorizedAdminSession).not.toHaveBeenCalled();
  });

  it("stores a Google-step challenge the same way", async () => {
    mocks.signInWithGoogle.mockResolvedValue(challenge);
    const response = await googleSignIn(
      post("/api/auth/session/google", { idToken: "token" }),
    );
    expect(await response.json()).toMatchObject({
      status: "two_factor_required",
    });
    expect(response.headers.get("set-cookie")).toContain(
      "__Host-admin-two-factor-challenge=",
    );
  });

  it("completes the challenge, admits the admin and sets the session", async () => {
    mocks.challengeCookie = storedChallenge();
    mocks.completeTwoFactorChallenge.mockResolvedValue(session);
    mocks.rejectUnauthorizedAdminSession.mockResolvedValue(undefined);

    const response = await completeTwoFactor(
      post("/api/auth/session/two-factor", {
        code: "123456",
        verificationMethod: "authenticator",
      }),
    );

    expect(mocks.completeTwoFactorChallenge).toHaveBeenCalledWith(
      {},
      {
        challenge: "opaque-challenge",
        code: "123456",
        verificationMethod: "authenticator",
      },
    );
    expect(mocks.rejectUnauthorizedAdminSession).toHaveBeenCalledWith(
      {},
      session,
    );
    const payload = await response.json();
    expect(payload).toEqual({
      expiresAtUtc: session.expiresAtUtc,
      status: "authenticated",
      tokenType: "Bearer",
    });
    const cookies = response.headers.get("set-cookie") ?? "";
    expect(cookies).toContain("__Host-admin-session=access-secret");
    expect(cookies).toMatch(/__Host-admin-two-factor-challenge=;/);
  });

  it("applies admin role admission after the second factor", async () => {
    mocks.challengeCookie = storedChallenge();
    mocks.completeTwoFactorChallenge.mockResolvedValue(session);
    mocks.rejectUnauthorizedAdminSession.mockResolvedValue(
      NextResponse.json({ status: 403 }, { status: 403 }),
    );

    const response = await completeTwoFactor(
      post("/api/auth/session/two-factor", {
        code: "123456",
        verificationMethod: "authenticator",
      }),
    );

    expect(response.status).toBe(403);
    const cookies = response.headers.get("set-cookie") ?? "";
    expect(cookies).not.toContain("access-secret");
    expect(cookies).toMatch(/__Host-admin-two-factor-challenge=;/);
  });

  it("rejects a malformed code without calling the backend", async () => {
    mocks.challengeCookie = storedChallenge();
    const response = await completeTwoFactor(
      post("/api/auth/session/two-factor", {
        challenge: "attacker-supplied",
        code: "12ab",
        verificationMethod: "authenticator",
      }),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "invalid_two_factor_code",
    });
    expect(mocks.completeTwoFactorChallenge).not.toHaveBeenCalled();
  });

  it("refuses a missing or expired challenge and clears it", async () => {
    for (const cookie of [undefined, storedChallenge("2000-01-01T00:00:00Z")]) {
      mocks.challengeCookie = cookie;
      const response = await completeTwoFactor(
        post("/api/auth/session/two-factor", {
          code: "123456",
          verificationMethod: "authenticator",
        }),
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        code: "two_factor_challenge_invalid",
      });
    }
    expect(mocks.completeTwoFactorChallenge).not.toHaveBeenCalled();
  });

  it("keeps the challenge after a wrong code and drops it when terminal", async () => {
    mocks.challengeCookie = storedChallenge();
    mocks.completeTwoFactorChallenge.mockRejectedValueOnce(
      new ApiError({
        code: "invalid_two_factor_code",
        kind: "validation",
        safeMessage: "Invalid code",
        status: 400,
      }),
    );
    const wrong = await completeTwoFactor(
      post("/api/auth/session/two-factor", {
        code: "000000",
        verificationMethod: "authenticator",
      }),
    );
    expect(wrong.status).toBe(400);
    expect(wrong.headers.get("set-cookie") ?? "").not.toContain(
      "__Host-admin-two-factor-challenge",
    );

    mocks.completeTwoFactorChallenge.mockRejectedValueOnce(
      new ApiError({
        code: "two_factor_challenge_exhausted",
        kind: "validation",
        safeMessage: "Exhausted",
        status: 400,
      }),
    );
    const exhausted = await completeTwoFactor(
      post("/api/auth/session/two-factor", {
        code: "111111",
        verificationMethod: "authenticator",
      }),
    );
    expect(exhausted.headers.get("set-cookie")).toMatch(
      /__Host-admin-two-factor-challenge=;/,
    );
  });

  it("accepts a recovery code and clears the challenge on cancel", async () => {
    mocks.challengeCookie = storedChallenge();
    mocks.completeTwoFactorChallenge.mockResolvedValue(session);
    mocks.rejectUnauthorizedAdminSession.mockResolvedValue(undefined);
    const response = await completeTwoFactor(
      post("/api/auth/session/two-factor", {
        code: "ABCDE12345",
        verificationMethod: "recovery_code",
      }),
    );
    expect(response.status).toBe(200);

    const cancelled = await cancelTwoFactor();
    expect(cancelled.status).toBe(204);
    expect(cancelled.headers.get("set-cookie")).toMatch(
      /__Host-admin-two-factor-challenge=;/,
    );
  });
});

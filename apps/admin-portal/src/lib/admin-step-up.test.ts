import { ApiError } from "@template/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// A plain stub (not a spy): verification outcomes are scripted per test.
const stub = vi.hoisted(() => ({
  calls: [] as unknown[],
  result: (): Promise<unknown> => Promise.resolve(undefined),
}));
vi.mock("@/lib/server-api", () => ({
  createAppServerApiClient: async () => ({
    adminUsers: {
      verifyStepUp: (request: unknown) => {
        stub.calls.push(request);
        return stub.result();
      },
    },
  }),
}));

import {
  STEP_UP_AUTHORIZATION_HEADER,
  readAdminStepUpCode,
  readAuditReason,
  withAdminStepUp,
} from "./admin-step-up";

const intendedRequest = {
  body: { reason: "Customer request", tenantId: "t" },
  method: "POST",
  path: "/api/v1/admin/subscriptions/s/immediate-cancellation",
  query: null,
};

describe("admin step-up BFF helper", () => {
  beforeEach(() => {
    stub.calls = [];
  });
  const resolveProof = () => {
    stub.result = () =>
      Promise.resolve({
        authorizationToken: "proof-token",
        expiresAtUtc: "2026-12-04T00:05:00Z",
      });
  };

  it("reads only a 6-digit code from the same-origin header", () => {
    const request = (value?: string) =>
      new Request("https://admin.test/api", {
        headers: value === undefined ? {} : { "X-Admin-Step-Up-Code": value },
      });
    expect(readAdminStepUpCode(request("123456"))).toBe("123456");
    expect(readAdminStepUpCode(request("12345"))).toBeNull();
    expect(readAdminStepUpCode(request("12345a"))).toBeNull();
    expect(readAdminStepUpCode(request())).toBeNull();
  });

  it("verifies the exact intended request, then attaches the proof once", async () => {
    resolveProof();
    const perform = vi.fn().mockResolvedValue({ ok: true });

    await expect(
      withAdminStepUp({
        code: "123456",
        intendedRequest,
        operation: "admin.subscriptions.cancel-immediately",
        perform,
      }),
    ).resolves.toEqual({ ok: true });

    expect(stub.calls).toEqual([
      {
        code: "123456",
        intendedRequest,
        operation: "admin.subscriptions.cancel-immediately",
        verificationMethod: "authenticator",
      },
    ]);
    expect(perform).toHaveBeenCalledTimes(1);
    expect(perform).toHaveBeenCalledWith({
      [STEP_UP_AUTHORIZATION_HEADER]: "proof-token",
    });
  });

  it("never performs the mutation when verification fails", async () => {
    stub.result = () =>
      Promise.reject(
        new ApiError({
          code: "mfa_verification_failed",
          kind: "unauthorized",
          safeMessage: "Invalid code",
          status: 401,
        }),
      );
    const perform = vi.fn();
    const failure: unknown = await withAdminStepUp({
      code: "000000",
      intendedRequest,
      operation: "admin.subscriptions.cancel-immediately",
      perform,
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).code).toBe("mfa_verification_failed");
    expect(perform).not.toHaveBeenCalled();
  });

  it("does not retry a mutation whose single-use proof was rejected", async () => {
    resolveProof();
    const perform = vi.fn().mockRejectedValue(
      new ApiError({
        code: "mfa_proof_consumed",
        kind: "forbidden",
        safeMessage: "consumed",
        status: 403,
      }),
    );
    await expect(
      withAdminStepUp({
        code: "123456",
        intendedRequest,
        operation: "admin.subscriptions.cancel-immediately",
        perform,
      }),
    ).rejects.toMatchObject({ code: "mfa_proof_consumed" });
    expect(stub.calls).toHaveLength(1);
    expect(perform).toHaveBeenCalledTimes(1);
  });

  it("trims audit reasons and rejects empty or oversized ones", () => {
    expect(readAuditReason("  Customer request ", 10_000)).toBe(
      "Customer request",
    );
    expect(readAuditReason("   ", 1000)).toBeNull();
    expect(readAuditReason("x".repeat(1001), 1000)).toBeNull();
    expect(readAuditReason(42, 1000)).toBeNull();
  });
});

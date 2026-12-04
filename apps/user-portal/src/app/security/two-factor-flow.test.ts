import { ApiError } from "@template/api-client";
import { describe, expect, it, vi } from "vitest";
import {
  proofSchema,
  submitTwoFactorProof,
  twoFactorStatusError,
  verifyEnrollment,
} from "./two-factor-flow";

// Test-only values; never real credentials.
const TEST_CODES = ["AAAAA11111", "BBBBB22222"];

const apiError = (status: number, safeMessage = "Request failed.") =>
  new ApiError({ kind: "unexpected", safeMessage, status });

describe("two-factor validation", () => {
  it("keeps the discriminated proof: 6-digit authenticator or 10-char recovery code", () => {
    expect(
      proofSchema.safeParse({
        code: "123456",
        verificationMethod: "authenticator",
      }).success,
    ).toBe(true);
    expect(
      proofSchema.safeParse({
        code: "AB12CD34EF",
        verificationMethod: "recovery_code",
      }).success,
    ).toBe(true);
    for (const proof of [
      { code: "AB12CD34EF", verificationMethod: "authenticator" },
      { code: "ab12cd34ef", verificationMethod: "recovery_code" },
      { code: "AB12-CD34E", verificationMethod: "recovery_code" },
      { code: "", verificationMethod: "recovery_code" },
      { code: "123456", verificationMethod: "confirm" },
    ]) {
      expect(proofSchema.safeParse(proof).success).toBe(false);
    }
  });
});

describe("two-factor mutations", () => {
  it("returns the recovery codes only after the backend verifies enrollment", async () => {
    const verify = vi.fn().mockResolvedValue({ recoveryCodes: TEST_CODES });

    await expect(verifyEnrollment({ code: "123456" }, verify)).resolves.toEqual(
      { codes: TEST_CODES, status: "verified" },
    );
    expect(verify).toHaveBeenCalledWith({ code: "123456" });
  });

  it("maps a rejected enrollment code to safe copy", async () => {
    await expect(
      verifyEnrollment({ code: "123456" }, () => Promise.reject(apiError(401))),
    ).resolves.toEqual({
      message: "The authenticator code is incorrect.",
      status: "failed",
    });
    await expect(
      verifyEnrollment({ code: "123456" }, () => Promise.reject(apiError(429))),
    ).resolves.toMatchObject({
      message: "Too many attempts. Try again later.",
    });
  });

  it("sends the disable proof unchanged and reports success after the backend", async () => {
    const disable = vi.fn().mockResolvedValue(undefined);
    const regenerate = vi.fn();
    const proof = {
      code: "AB12CD34EF",
      verificationMethod: "recovery_code" as const,
    };

    await expect(
      submitTwoFactorProof("disable", proof, { disable, regenerate }),
    ).resolves.toEqual({ status: "disabled" });
    expect(disable).toHaveBeenCalledWith(proof);
    expect(regenerate).not.toHaveBeenCalled();
  });

  it("returns regenerated codes only after the backend accepts the proof", async () => {
    const regenerate = vi.fn().mockResolvedValue({ recoveryCodes: TEST_CODES });
    const proof = {
      code: "123456",
      verificationMethod: "authenticator" as const,
    };

    await expect(
      submitTwoFactorProof("regenerate", proof, {
        disable: vi.fn(),
        regenerate,
      }),
    ).resolves.toEqual({ codes: TEST_CODES, status: "regenerated" });
    expect(regenerate).toHaveBeenCalledWith(proof);
  });

  it("keeps two-factor unchanged when the proof is rejected", async () => {
    await expect(
      submitTwoFactorProof(
        "disable",
        { code: "123456", verificationMethod: "authenticator" },
        { disable: () => Promise.reject(apiError(401)), regenerate: vi.fn() },
      ),
    ).resolves.toEqual({
      message: "The verification code is incorrect.",
      status: "failed",
    });
    await expect(
      submitTwoFactorProof(
        "regenerate",
        { code: "123456", verificationMethod: "authenticator" },
        { disable: vi.fn(), regenerate: () => Promise.reject(apiError(423)) },
      ),
    ).resolves.toMatchObject({
      message: "This account is temporarily locked.",
    });
  });
});

describe("two-factor presentation helpers", () => {
  it("explains status load failures", () => {
    expect(twoFactorStatusError(apiError(403))).toContain(
      "does not have permission",
    );
    expect(twoFactorStatusError(new Error("x"))).toBe(
      "Two-factor settings could not be loaded. Refresh and try again.",
    );
  });
});

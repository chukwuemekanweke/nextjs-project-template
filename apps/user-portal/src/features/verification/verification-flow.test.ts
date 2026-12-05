import { ApiError } from "@template/api-client";
import type { StartKycVerificationMutationResponse } from "@template/api-client/kyc";
import { describe, expect, it, vi } from "vitest";
import {
  createVerificationStarter,
  describeKycStartError,
  safeVerificationUrl,
} from "./verification-flow";

const response = (
  verificationUrl: string | null,
): StartKycVerificationMutationResponse => ({
  provider: "kycaid",
  status: "Pending",
  verificationId: "verification-1",
  verificationUrl,
});
const trustedProviderHosts = ["forms.kycaid.com"];

describe("verification start workflow", () => {
  it("navigates once to the backend-returned HTTPS URL", async () => {
    const navigate = vi.fn();
    const start = vi
      .fn()
      .mockResolvedValue(response("https://forms.kycaid.com/form/1"));
    const starter = createVerificationStarter({
      navigate,
      start,
      trustedProviderHosts,
    });

    await expect(starter.run()).resolves.toMatchObject({ type: "redirect" });

    expect(start).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith("https://forms.kycaid.com/form/1");
  });

  it("ignores duplicate clicks while a request is in flight", async () => {
    let resolve!: (value: StartKycVerificationMutationResponse) => void;
    const start = vi.fn(
      () =>
        new Promise<StartKycVerificationMutationResponse>((done) => {
          resolve = done;
        }),
    );
    const navigate = vi.fn();
    const starter = createVerificationStarter({
      navigate,
      start,
      trustedProviderHosts,
    });

    const first = starter.run();
    await expect(starter.run()).resolves.toEqual({ type: "ignored" });
    resolve(response("https://forms.kycaid.com/form/1"));
    await first;

    expect(start).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledOnce();
  });

  it("keeps a missing URL recoverable and rejects unsafe URLs", async () => {
    const navigate = vi.fn();
    for (const value of [null, "http://forms.kycaid.com/x", "javascript:x"]) {
      const starter = createVerificationStarter({
        navigate,
        start: vi.fn().mockResolvedValue(response(value)),
        trustedProviderHosts,
      });
      await expect(starter.run()).resolves.toEqual({ type: "preparing" });
    }
    expect(navigate).not.toHaveBeenCalled();
    expect(
      safeVerificationUrl("not a url", trustedProviderHosts),
    ).toBeUndefined();
  });

  it.each([
    ["https://forms.kycaid.com/form/1", true],
    ["https://evil.example/form/1", false],
    ["https://forms.kycaid.com.evil.example/form/1", false],
    ["https://user:secret@forms.kycaid.com/form/1", false],
    ["http://forms.kycaid.com/form/1", false],
    ["javascript:alert(1)", false],
    ["not a url", false],
    [null, false],
  ])("validates provider URL %s", (value, accepted) => {
    expect(Boolean(safeVerificationUrl(value, trustedProviderHosts))).toBe(
      accepted,
    );
  });

  it("never navigates to an untrusted HTTPS URL", async () => {
    const navigate = vi.fn();
    const starter = createVerificationStarter({
      navigate,
      start: vi
        .fn()
        .mockResolvedValue(response("https://forms.kycaid.com.evil.example/x")),
      trustedProviderHosts,
    });

    await expect(starter.run()).resolves.toEqual({ type: "preparing" });
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    [400, "first and last name"],
    [404, "profile is not ready"],
    [409, "state changed"],
    [503, "still being prepared"],
  ])(
    "uses status-based messaging for %s without parsing detail",
    (status, text) => {
      expect(
        describeKycStartError(
          new ApiError({
            detail: "fragile provider text",
            kind: "server",
            safeMessage: "Request failed",
            status,
          }),
        ),
      ).toContain(text);
    },
  );

  it.each([
    ["kyc_profile_incomplete", 400, "first and last name"],
    ["kyc_already_verified", 409, "already verified"],
    ["kyc_provider_unavailable", 503, "service is unavailable"],
  ])("names the %s problem from its code", (code, status, text) => {
    expect(
      describeKycStartError(
        new ApiError({ code, kind: "server", safeMessage: "x", status }),
      ),
    ).toContain(text);
  });
});

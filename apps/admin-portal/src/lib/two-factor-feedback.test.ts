import { describe, expect, it } from "vitest";
import { twoFactorFeedback } from "./two-factor-feedback";

describe("twoFactorFeedback", () => {
  it("asks for a fresh sign-in when the challenge can no longer succeed", () => {
    for (const code of [
      "two_factor_challenge_expired",
      "two_factor_challenge_exhausted",
      "two_factor_challenge_consumed",
      "two_factor_challenge_invalid",
    ]) {
      expect(twoFactorFeedback(400, code)).toMatchObject({
        restartRequired: true,
        title: "Verification expired",
      });
    }
    expect(twoFactorFeedback(410, undefined).restartRequired).toBe(true);
  });

  it("lets the admin retype a wrong code", () => {
    expect(twoFactorFeedback(400, "invalid_two_factor_code")).toMatchObject({
      restartRequired: false,
      title: "Incorrect code",
    });
  });

  it("ends the attempt for a non-admin account or a locked account", () => {
    expect(twoFactorFeedback(403, undefined)).toMatchObject({
      restartRequired: true,
      title: "Access denied",
    });
    expect(twoFactorFeedback(423, undefined).restartRequired).toBe(true);
  });

  it("uses generic copy for transport failures", () => {
    expect(twoFactorFeedback(0, undefined)).toMatchObject({
      restartRequired: false,
      title: "Verification unavailable",
    });
    expect(twoFactorFeedback(429, undefined).title).toBe("Too many requests");
  });
});

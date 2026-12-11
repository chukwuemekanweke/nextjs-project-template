import { describe, expect, it } from "vitest";
import {
  signInFeedback,
  signInNotice,
  signInPathWithNotice,
} from "./sign-in-feedback";
import { safeSignInError } from "./sign-in";

describe("admin signInFeedback", () => {
  it.each([
    [401, "Incorrect email or password", "error"],
    [403, "Access denied", "error"],
    [423, "Account locked", "error"],
    [429, "Too many requests", "warning"],
    [409, "Sign-in unavailable", "error"],
    [0, "Sign-in unavailable", "error"],
  ] as const)("maps %i to %s", (status, title, variant) => {
    expect(signInFeedback(status)).toEqual({
      message: safeSignInError(status),
      title,
      variant,
    });
  });
});

describe("admin sign-in notices", () => {
  it("builds the sign-in path for a session the portal ended", () => {
    expect(signInPathWithNotice()).toBe("/sign-in");
    expect(signInPathWithNotice("admin_access_revoked")).toBe(
      "/sign-in?notice=admin_access_revoked",
    );
  });

  it("keeps an expiry's returnTo and never leaves the sign-in page", () => {
    expect(
      signInPathWithNotice(
        "sign_out_unconfirmed",
        "/sign-in?returnTo=%2Fusers%3Fpage%3D2",
      ),
    ).toBe("/sign-in?returnTo=%2Fusers%3Fpage%3D2&notice=sign_out_unconfirmed");
    for (const href of ["/users", "https://evil.test/sign-in", "//evil.test"]) {
      expect(signInPathWithNotice("sign_out_unconfirmed", href)).toBe(
        "/sign-in?notice=sign_out_unconfirmed",
      );
    }
  });

  it("explains a sign-out the BFF could not confirm", () => {
    expect(signInNotice("sign_out_unconfirmed")).toMatchObject({
      title: "Sign-out not confirmed",
      variant: "warning",
    });
  });

  it("shows a known notice and ignores anything else", () => {
    expect(signInNotice("admin_access_revoked")).toMatchObject({
      title: "Admin access removed",
      variant: "warning",
    });
    for (const value of [undefined, "", "toString", "<script>", 1]) {
      expect(signInNotice(value)).toBeUndefined();
    }
  });
});

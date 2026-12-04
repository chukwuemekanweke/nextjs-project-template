import { ApiError } from "@template/api-client";
import { describe, expect, it } from "vitest";
import {
  enrollmentFailureMessage,
  enrollmentStatusError,
} from "./two-factor-enrollment";

describe("admin authenticator enrollment copy", () => {
  it("uses safe copy, never backend text", () => {
    const rejected = new ApiError({
      kind: "unauthorized",
      safeMessage: "secret detail",
      status: 401,
    });
    expect(enrollmentFailureMessage(rejected)).toMatch(/wasn't accepted/);
    expect(enrollmentFailureMessage(rejected)).not.toContain("secret");
    expect(enrollmentFailureMessage(new Error("boom"))).not.toContain("boom");
  });

  it("explains an already-enrolled account and status failures", () => {
    const conflict = new ApiError({
      kind: "conflict",
      safeMessage: "x",
      status: 409,
    });
    expect(enrollmentFailureMessage(conflict)).toMatch(/already set up/);
    const forbidden = new ApiError({
      kind: "forbidden",
      safeMessage: "x",
      status: 403,
    });
    expect(enrollmentStatusError(forbidden)).toMatch(/Sign out/);
  });
});

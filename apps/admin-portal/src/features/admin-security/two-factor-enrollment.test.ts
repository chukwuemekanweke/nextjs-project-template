import { ApiError } from "@template/api-client";
import { describe, expect, it } from "vitest";
import {
  CLOSED_ENROLLMENT,
  enrollmentDialogReducer,
  enrollmentFailureMessage,
  enrollmentSchema,
  groupSetupKey,
} from "./two-factor-enrollment";

describe("admin authenticator enrollment steps", () => {
  it("moves intro → scan → codes and closes only after the codes are saved", () => {
    let state = enrollmentDialogReducer(CLOSED_ENROLLMENT, { type: "open" });
    state = enrollmentDialogReducer(state, { type: "start" });
    expect(state).toEqual({ step: "scan" });
    state = enrollmentDialogReducer(state, {
      codes: ["AAAA1BBBB2"],
      type: "enrolled",
    });
    expect(enrollmentDialogReducer(state, { type: "dismiss" })).toBe(state);
    expect(enrollmentDialogReducer(state, { type: "finish" })).toBe(state);
    state = enrollmentDialogReducer(state, {
      saved: true,
      type: "confirm-saved",
    });
    expect(enrollmentDialogReducer(state, { type: "finish" })).toEqual(
      CLOSED_ENROLLMENT,
    );
  });

  it("keeps the code a six-digit string, leading zeros included", () => {
    expect(enrollmentSchema.safeParse({ code: "012345" }).success).toBe(true);
    expect(enrollmentSchema.safeParse({ code: "12345" }).success).toBe(false);
    expect(enrollmentSchema.safeParse({ code: 123456 }).success).toBe(false);
  });

  it("groups the manual key for reading only", () => {
    expect(groupSetupKey("JBSWY3DPEHPK3PXP")).toBe("JBSW Y3DP EHPK 3PXP");
  });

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
});

import { describe, expect, it } from "vitest";
import {
  CLOSED_SETUP_DIALOG,
  canFinishSetup,
  enrollmentSchema,
  groupSetupKey,
  isSetupDismissible,
  recoveryCodesFileContents,
  setupDialogReducer,
  setupStepLabel,
  type SetupDialogState,
} from "./two-factor-setup";

// Test-only values; never real credentials.
const TEST_CODES = ["AAAAA11111", "BBBBB22222"];

describe("two-factor setup dialog steps", () => {
  it("walks through the three steps: explain, scan and verify, save codes", () => {
    let state: SetupDialogState = setupDialogReducer(CLOSED_SETUP_DIALOG, {
      type: "open",
    });
    expect(state).toEqual({ step: "intro" });
    expect(setupStepLabel(state)).toBe("Step 1 of 3");

    state = setupDialogReducer(state, { type: "start" });
    expect(state).toEqual({ step: "scan" });
    expect(setupStepLabel(state)).toBe("Step 2 of 3");

    state = setupDialogReducer(state, {
      codes: TEST_CODES,
      source: "enrollment",
      type: "codes",
    });
    expect(state).toEqual({
      codes: TEST_CODES,
      saved: false,
      source: "enrollment",
      step: "codes",
    });
    expect(setupStepLabel(state)).toBe("Step 3 of 3 · shown once");
  });

  it("goes back from scanning to the explanation", () => {
    expect(setupDialogReducer({ step: "scan" }, { type: "back" })).toEqual({
      step: "intro",
    });
  });

  it("gates Finish on confirming the recovery codes were saved", () => {
    const codes: SetupDialogState = {
      codes: TEST_CODES,
      saved: false,
      source: "enrollment",
      step: "codes",
    };
    expect(canFinishSetup(codes)).toBe(false);
    expect(setupDialogReducer(codes, { type: "finish" })).toBe(codes);

    const saved = setupDialogReducer(codes, {
      saved: true,
      type: "confirm-saved",
    });
    expect(canFinishSetup(saved)).toBe(true);
    expect(setupDialogReducer(saved, { type: "finish" })).toEqual(
      CLOSED_SETUP_DIALOG,
    );

    const unticked = setupDialogReducer(saved, {
      saved: false,
      type: "confirm-saved",
    });
    expect(canFinishSetup(unticked)).toBe(false);
  });

  it("cannot be dismissed while one-time codes are shown, and drops them when closed", () => {
    const codes: SetupDialogState = {
      codes: TEST_CODES,
      saved: true,
      source: "regeneration",
      step: "codes",
    };
    expect(isSetupDismissible(codes)).toBe(false);
    expect(setupDialogReducer(codes, { type: "dismiss" })).toBe(codes);
    expect(setupStepLabel(codes)).toBe("Shown once");

    const closed = setupDialogReducer(codes, { type: "finish" });
    expect(closed).toEqual({ step: "closed" });
    expect(JSON.stringify(closed)).not.toContain(TEST_CODES[0]);
  });

  it("closes and reopens cleanly before codes are shown", () => {
    const dismissed = setupDialogReducer({ step: "scan" }, { type: "dismiss" });
    expect(dismissed).toEqual(CLOSED_SETUP_DIALOG);
    expect(setupDialogReducer(dismissed, { type: "open" })).toEqual({
      step: "intro",
    });
  });
});

describe("two-factor setup validation", () => {
  it("requires exactly six digits for an authenticator code", () => {
    expect(enrollmentSchema.safeParse({ code: "123456" }).success).toBe(true);
    for (const code of ["12345", "1234567", "12a456", ""]) {
      expect(enrollmentSchema.safeParse({ code }).success).toBe(false);
    }
  });
});

describe("two-factor setup presentation helpers", () => {
  it("groups the manual key for reading without changing its characters", () => {
    const key = "JBSWY3DPEHPK3PXP4F2A";
    const grouped = groupSetupKey(key);
    expect(grouped).toBe("JBSW Y3DP EHPK 3PXP 4F2A");
    expect(grouped.replaceAll(" ", "")).toBe(key);
  });

  it("writes recovery codes to the download exactly as returned", () => {
    const contents = recoveryCodesFileContents(TEST_CODES);
    for (const code of TEST_CODES) {
      expect(contents.split("\n")).toContain(code);
    }
  });
});

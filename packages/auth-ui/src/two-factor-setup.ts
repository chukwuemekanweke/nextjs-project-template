import { z } from "zod";

/*
 * Authenticator setup steps shared by the User Portal and Admin Portal:
 * 1 explain, 2 scan and verify a code, 3 save the one-time recovery codes.
 * Recovery codes live only in this state (ephemeral React state): never in a
 * URL, storage, logs or the query cache. Error copy, backend calls and what
 * happens after setup stay in each application.
 */

/** Backend contract: a six-digit TOTP code, kept as a string. */
export const enrollmentSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the six-digit code."),
});

export type EnrollmentValues = z.infer<typeof enrollmentSchema>;

/** Codes from first enrollment, or a later regeneration (User Portal). */
export type RecoveryCodeSource = "enrollment" | "regeneration";

export type SetupDialogState =
  | { step: "closed" }
  | { step: "intro" }
  | { step: "scan" }
  | {
      codes: readonly string[];
      saved: boolean;
      source: RecoveryCodeSource;
      step: "codes";
    };

export type SetupDialogEvent =
  | { type: "open" }
  | { type: "start" }
  | { type: "back" }
  | { codes: readonly string[]; source: RecoveryCodeSource; type: "codes" }
  | { saved: boolean; type: "confirm-saved" }
  | { type: "finish" }
  | { type: "dismiss" };

export const CLOSED_SETUP_DIALOG: SetupDialogState = { step: "closed" };

export function setupDialogReducer(
  state: SetupDialogState,
  event: SetupDialogEvent,
): SetupDialogState {
  switch (event.type) {
    case "open":
      return { step: "intro" };
    case "start":
      return state.step === "intro" ? { step: "scan" } : state;
    case "back":
      return state.step === "scan" ? { step: "intro" } : state;
    case "codes":
      return {
        codes: event.codes,
        saved: false,
        source: event.source,
        step: "codes",
      };
    case "confirm-saved":
      return state.step === "codes" ? { ...state, saved: event.saved } : state;
    case "finish":
      return canFinishSetup(state) ? CLOSED_SETUP_DIALOG : state;
    case "dismiss":
      return isSetupDismissible(state) ? CLOSED_SETUP_DIALOG : state;
  }
}

/** Finish is gated on confirming the one-time codes were saved. */
export function canFinishSetup(state: SetupDialogState): boolean {
  return state.step === "codes" && state.saved;
}

/**
 * Once codes are on screen the dialog can only be left through Finish, so
 * they cannot be lost by Escape or the close button.
 */
export function isSetupDismissible(state: SetupDialogState): boolean {
  return state.step !== "codes";
}

/** "Step n of 3" for enrollment; regenerated codes are a single step. */
export function setupStepLabel(state: SetupDialogState): string | undefined {
  if (state.step === "intro") return "Step 1 of 3";
  if (state.step === "scan") return "Step 2 of 3";
  if (state.step === "codes" && state.source === "enrollment")
    return "Step 3 of 3 · shown once";
  if (state.step === "codes") return "Shown once";
  return undefined;
}

/** Readability only: groups the manual key in fours. Copy uses the raw key. */
export function groupSetupKey(sharedKey: string): string {
  return sharedKey.replace(/\s+/g, "").replace(/(.{4})(?=.)/g, "$1 ");
}

/** Plain-text file contents for the presentation-only download. */
export function recoveryCodesFileContents(codes: readonly string[]): string {
  return [
    "Two-factor authentication recovery codes",
    "Each code can be used only once.",
    "",
    ...codes,
    "",
  ].join("\n");
}

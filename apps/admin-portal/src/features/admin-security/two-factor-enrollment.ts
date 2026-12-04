import { isApiError } from "@template/api-client";
import { z } from "zod";

/*
 * Admin authenticator enrollment (CAF-FE-019). Mirrors the User Portal's
 * three-step setup (explain, scan and verify, save recovery codes) against
 * the same backend contract. The shared key and recovery codes live only in
 * this dialog's React state: never in a URL, storage, logs or query cache.
 */

export const enrollmentSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the six-digit code."),
});

export type EnrollmentValues = z.infer<typeof enrollmentSchema>;

export type EnrollmentDialogState =
  | { step: "closed" }
  | { step: "intro" }
  | { step: "scan" }
  | { codes: readonly string[]; saved: boolean; step: "codes" };

export type EnrollmentDialogEvent =
  | { type: "open" }
  | { type: "start" }
  | { type: "back" }
  | { codes: readonly string[]; type: "enrolled" }
  | { saved: boolean; type: "confirm-saved" }
  | { type: "finish" }
  | { type: "dismiss" };

export const CLOSED_ENROLLMENT: EnrollmentDialogState = { step: "closed" };

export function enrollmentDialogReducer(
  state: EnrollmentDialogState,
  event: EnrollmentDialogEvent,
): EnrollmentDialogState {
  switch (event.type) {
    case "open":
      return { step: "intro" };
    case "start":
      return state.step === "intro" ? { step: "scan" } : state;
    case "back":
      return state.step === "scan" ? { step: "intro" } : state;
    case "enrolled":
      return { codes: event.codes, saved: false, step: "codes" };
    case "confirm-saved":
      return state.step === "codes" ? { ...state, saved: event.saved } : state;
    case "finish":
      return canFinishEnrollment(state) ? CLOSED_ENROLLMENT : state;
    case "dismiss":
      return isEnrollmentDismissible(state) ? CLOSED_ENROLLMENT : state;
  }
}

/** Finish is gated on confirming the one-time codes were saved. */
export function canFinishEnrollment(state: EnrollmentDialogState): boolean {
  return state.step === "codes" && state.saved;
}

/**
 * Once recovery codes are on screen the dialog closes only through Finish,
 * so they cannot be lost by Escape or the close button.
 */
export function isEnrollmentDismissible(state: EnrollmentDialogState) {
  return state.step !== "codes";
}

export function enrollmentStepLabel(
  state: EnrollmentDialogState,
): string | undefined {
  if (state.step === "intro") return "Step 1 of 3";
  if (state.step === "scan") return "Step 2 of 3";
  if (state.step === "codes") return "Step 3 of 3 · shown once";
  return undefined;
}

/** Readability only: groups the manual key in fours. Copy uses the raw key. */
export function groupSetupKey(sharedKey: string): string {
  return sharedKey.replace(/\s+/g, "").replace(/(.{4})(?=.)/g, "$1 ");
}

/** Safe copy for a failed setup or verification (never backend text). */
export function enrollmentFailureMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.status === 400 || error.status === 401) {
      return "That code wasn't accepted. Enter the current code from your authenticator app.";
    }
    if (error.status === 409) {
      return "An authenticator is already set up for this account. Reload the page to see its status.";
    }
    if (error.status === 423) return "This account is temporarily locked.";
    if (error.status === 429) return "Too many attempts. Try again later.";
  }
  return "Two-factor settings couldn't be updated. Try again.";
}

export function enrollmentStatusError(error: unknown): string {
  if (isApiError(error) && error.status === 403) {
    return "Your session can't read two-factor settings. Sign out and sign in again.";
  }
  return "Two-factor settings couldn't be loaded. Refresh and try again.";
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

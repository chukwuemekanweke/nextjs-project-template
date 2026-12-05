/**
 * `X-Flow-Id` names a business journey that spans several requests
 * (checkout, onboarding, MFA). The backend accepts at most 128 characters of
 * `A-Z a-z 0-9 . _ : -`, replaces anything else with a generated id, and
 * echoes the id it used in every response and error body. It is
 * observability metadata, never a credential.
 */
export const FLOW_ID_HEADER = "X-Flow-Id";

export const FLOW_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export function isValidFlowId(value: unknown): value is string {
  return typeof value === "string" && FLOW_ID_PATTERN.test(value);
}

/** A new journey id (UUID without dashes, like the backend's own). */
export function createFlowId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return uuid
    ? uuid.replace(/-/g, "")
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

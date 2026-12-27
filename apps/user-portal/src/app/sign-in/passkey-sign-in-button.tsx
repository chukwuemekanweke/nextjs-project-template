"use client";
import {
  coordinateAuthentication,
  protectAuthenticationContinuation,
} from "@/lib/session-fetch";

import { Button, FingerprintIcon } from "@template/ui-core";
import { useRef, useState } from "react";
import {
  signInWithPasskey,
  type PasskeySignInResult,
} from "@/lib/passkey-sign-in";
import { useWebAuthnSupport } from "@/lib/use-webauthn-support";

export function PasskeySignInButton({
  disabled,
  onOutcome,
  onPendingChange,
}: Readonly<{
  disabled?: boolean;
  onOutcome: (result: PasskeySignInResult) => void;
  onPendingChange?: (pending: boolean) => void;
}>) {
  const supported = useWebAuthnSupport();
  const [pending, setPending] = useState(false);
  const active = useRef(false);

  async function start() {
    if (active.current) return;
    active.current = true;
    setPending(true);
    onPendingChange?.(true);
    try {
      const result = await signInWithPasskey({
        complete: (operation) =>
          coordinateAuthentication(async () => {
            const completed = await operation();
            if (completed.status === "two_factor_required")
              protectAuthenticationContinuation();
            if (
              completed.status !== "error" &&
              completed.status !== "cancelled"
            )
              onOutcome(completed);
            return completed;
          }),
      });
      if (result.status === "error" || result.status === "cancelled")
        onOutcome(result);
    } finally {
      active.current = false;
      setPending(false);
      onPendingChange?.(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        aria-describedby={
          supported === false ? "passkey-unsupported" : undefined
        }
        disabled={disabled || supported !== true}
        fullWidth
        leadingIcon={<FingerprintIcon />}
        loading={pending}
        onClick={() => void start()}
        variant="secondary"
      >
        {pending ? "Waiting for your passkey…" : "Sign in with passkey"}
      </Button>
      {supported === false ? (
        <p
          className="text-small text-fg-muted text-center"
          id="passkey-unsupported"
        >
          Passkeys aren&apos;t supported in this browser. Use another sign-in
          method.
        </p>
      ) : null}
    </div>
  );
}

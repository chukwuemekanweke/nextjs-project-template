"use client";

import {
  TwoFactorSetupDialog as SharedTwoFactorSetupDialog,
  type SetupDialogProps as SharedSetupDialogProps,
} from "@template/auth-ui";

export type SetupDialogProps = Omit<SharedSetupDialogProps, "intro">;

/**
 * Authenticator setup inside `/security`: the shared three-step dialog
 * (`@template/auth-ui`) with the User Portal's explanation.
 */
export function TwoFactorSetupDialog(props: SetupDialogProps) {
  return (
    <SharedTwoFactorSetupDialog
      {...props}
      intro={
        <>
          <p>
            Two-factor authentication asks for a code from an authenticator app
            whenever you start a new session.
          </p>
          <p>
            Install an authenticator app such as Google Authenticator, Microsoft
            Authenticator, 1Password or Authy, then continue to link it to your
            account.
          </p>
        </>
      }
    />
  );
}

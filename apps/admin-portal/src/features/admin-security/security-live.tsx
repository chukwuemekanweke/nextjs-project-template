"use client";

import type { TwoFactorStatusResponse } from "@template/api-client/authentication";
import {
  useSetupTwoFactor,
  useTwoFactorStatus,
  useVerifyTwoFactorEnrollment,
} from "@template/api-react/authentication";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  ErrorState,
  IconTile,
  KeyIcon,
  ListRow,
  SkeletonList,
  SmartphoneIcon,
} from "@template/ui-core";
import { useCallback, useReducer, useState } from "react";
import { AdminPageHeader } from "@/components/integration-status";
import {
  CLOSED_SETUP_DIALOG,
  TwoFactorSetupDialog,
  canFinishSetup,
  isSetupDismissible,
  setupDialogReducer,
  type EnrollmentValues,
} from "@template/auth-ui";
import {
  enrollmentFailureMessage,
  enrollmentStatusError,
} from "./two-factor-enrollment";

export const SECURITY_PAGE_TITLE = "Account security";

/**
 * Where an administrator enrolls an authenticator (CAF-FE-019). Step-up MFA
 * for every privileged admin change needs one, so this page is reachable
 * from any admitted session (no MFA needed to open it) and from the
 * step-up dialog's "enrollment required" error. The setup key and recovery
 * codes stay in this component's state and are dropped when the dialog
 * finishes or is dismissed. Turning MFA off and regenerating recovery codes
 * are not offered here: an administrator without MFA cannot make
 * privileged changes, and neither action has an admin product decision.
 */
export function SecurityLive() {
  const status = useTwoFactorStatus();
  const setup = useSetupTwoFactor();
  const verify = useVerifyTwoFactorEnrollment();
  const [dialog, dispatch] = useReducer(
    setupDialogReducer,
    CLOSED_SETUP_DIALOG,
  );
  const [setupError, setSetupError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const dismissNotice = useCallback(() => setNotice(undefined), []);

  function clearSensitiveState() {
    setup.reset();
    verify.reset();
    setSetupError(undefined);
  }

  function openEnrollment() {
    clearSensitiveState();
    setNotice(undefined);
    dispatch({ type: "open" });
  }

  async function startSetup() {
    if (setup.isPending) return;
    setup.reset();
    setSetupError(undefined);
    dispatch({ type: "start" });
    try {
      await setup.mutateAsync();
    } catch (error) {
      setSetupError(enrollmentFailureMessage(error));
    }
  }

  async function verifyCode(values: EnrollmentValues) {
    try {
      const result = await verify.mutateAsync(values);
      // Drop the setup secret as soon as enrollment is verified.
      setup.reset();
      verify.reset();
      dispatch({
        codes: result.recoveryCodes,
        source: "enrollment",
        type: "codes",
      });
      return undefined;
    } catch (error) {
      return enrollmentFailureMessage(error);
    }
  }

  function finish() {
    if (!canFinishSetup(dialog)) return;
    clearSensitiveState();
    setNotice(
      "Your authenticator is set up. Use it to confirm privileged changes.",
    );
    dispatch({ type: "finish" });
  }

  function dismiss() {
    if (!isSetupDismissible(dialog) || verify.isPending) return;
    clearSensitiveState();
    dispatch({ type: "dismiss" });
  }

  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
        description="Your own sign-in protection. Privileged admin changes need a code from your authenticator app."
        title={SECURITY_PAGE_TITLE}
      />
      <Card>
        <CardHeader>
          <div className="min-w-0">
            <CardTitle>Two-factor authentication</CardTitle>
            <p className="text-small text-fg-muted mt-0.5">
              Required to confirm privileged changes, and asked for when you
              sign in.
            </p>
          </div>
        </CardHeader>
        {notice ? (
          <div className="px-4 pt-4 md:px-6">
            <Alert onDismiss={dismissNotice} variant="success">
              {notice}
            </Alert>
          </div>
        ) : null}
        {status.isPending ? (
          <SkeletonList label="Loading two-factor settings" rows={2} />
        ) : status.isError ? (
          <ErrorState
            description={enrollmentStatusError(status.error)}
            title="Two-factor settings unavailable"
          />
        ) : (
          <TwoFactorStatusRows onEnroll={openEnrollment} status={status.data} />
        )}
      </Card>
      <TwoFactorSetupDialog
        intro={
          <>
            <p>
              Privileged admin changes, such as locking a user or editing a
              plan, ask for a fresh code from an authenticator app. Signing in
              will also ask for one.
            </p>
            <p>
              Install an authenticator app such as Google Authenticator,
              Microsoft Authenticator, 1Password or Authy, then continue to link
              it to your account.
            </p>
          </>
        }
        onBack={() => {
          clearSensitiveState();
          dispatch({ type: "back" });
        }}
        onDismiss={dismiss}
        onFinish={finish}
        onSavedChange={(saved) => dispatch({ saved, type: "confirm-saved" })}
        onStart={() => void startSetup()}
        onVerify={verifyCode}
        setup={{
          data: setup.data,
          error: setupError,
          pending: setup.isPending,
        }}
        recoveryCodesFileName="admin-two-factor-recovery-codes.txt"
        state={dialog}
        title="Set up an authenticator app"
        verifying={verify.isPending}
      />
    </section>
  );
}

/** Enrolled or not-enrolled rows from the backend status. */
export function TwoFactorStatusRows({
  onEnroll,
  status,
}: Readonly<{
  onEnroll: () => void;
  status: TwoFactorStatusResponse;
}>) {
  if (!status.enabled) {
    return (
      <ul aria-label="Two-factor authentication">
        <ListRow
          actions={<Button onClick={onEnroll}>Set up authenticator</Button>}
          as="li"
          description="Until you set one up, privileged changes such as locking a user, editing a plan or cancelling a subscription are refused."
          leading={
            <IconTile tone="neutral">
              <SmartphoneIcon />
            </IconTile>
          }
          title={
            <span className="flex flex-wrap items-center gap-2">
              Authenticator app
              <Badge tone="warning">
                <span className="sr-only">Two-factor authentication is </span>
                Not set up
              </Badge>
            </span>
          }
        />
      </ul>
    );
  }

  const remaining = status.recoveryCodesRemaining;

  return (
    <ul aria-label="Two-factor authentication">
      <ListRow
        as="li"
        description="You can confirm privileged changes with a code from your authenticator app."
        leading={
          <IconTile tone="success">
            <SmartphoneIcon />
          </IconTile>
        }
        title={
          <span className="flex flex-wrap items-center gap-2">
            Authenticator app
            <Badge tone="success">
              <span className="sr-only">Two-factor authentication is </span>
              Enabled
            </Badge>
          </span>
        }
      />
      <ListRow
        as="li"
        description={
          remaining === 0 ? (
            <span className="text-warning">
              No recovery codes left. Keep your authenticator safe; you can
              still sign in and confirm changes with it.
            </span>
          ) : (
            `${remaining} unused recovery ${remaining === 1 ? "code" : "codes"} for sign-in. Each code works once.`
          )
        }
        leading={
          <IconTile tone="neutral">
            <KeyIcon />
          </IconTile>
        }
        title="Recovery codes"
      />
    </ul>
  );
}

"use client";

import type { TwoFactorSetupResponse } from "@template/api-client/authentication";
import {
  ConfirmationCodeField,
  ValidatedForm,
  useValidatedForm,
} from "@template/forms";
import {
  Alert,
  Button,
  Checkbox,
  CopyIcon,
  Dialog,
  DownloadIcon,
  LoadingStatus,
  Panel,
  Skeleton,
} from "@template/ui-core";
import { QRCodeSVG } from "qrcode.react";
import { useId, useRef, useState } from "react";
import {
  canFinishEnrollment,
  enrollmentSchema,
  enrollmentStepLabel,
  groupSetupKey,
  isEnrollmentDismissible,
  recoveryCodesFileContents,
  type EnrollmentDialogState,
  type EnrollmentValues,
} from "./two-factor-enrollment";

export type EnrollmentDialogProps = Readonly<{
  onBack: () => void;
  onDismiss: () => void;
  onFinish: () => void;
  onSavedChange: (saved: boolean) => void;
  onStart: () => void;
  /** Resolves to a safe error message, or `undefined` once enrolled. */
  onVerify: (values: EnrollmentValues) => Promise<string | undefined>;
  setup: Readonly<{
    data?: TwoFactorSetupResponse;
    error?: string;
    pending: boolean;
  }>;
  state: EnrollmentDialogState;
  verifying: boolean;
}>;

/**
 * Authenticator setup for the signed-in administrator, in the User Portal's
 * three steps: explain, scan and verify a code, save the one-time recovery
 * codes. Presentation only; the screen owns the backend calls.
 */
export function TwoFactorEnrollmentDialog(props: EnrollmentDialogProps) {
  const { state } = props;
  const formId = useId();

  return (
    <Dialog
      description={enrollmentStepLabel(state)}
      dismissible={isEnrollmentDismissible(state) && !props.verifying}
      footer={<EnrollmentFooter {...props} formId={formId} />}
      onOpenChange={(open) => {
        if (!open) props.onDismiss();
      }}
      open={state.step !== "closed"}
      title={
        state.step === "codes"
          ? "Save your recovery codes"
          : "Set up an authenticator app"
      }
    >
      <EnrollmentBody {...props} formId={formId} />
    </Dialog>
  );
}

function EnrollmentBody({
  formId,
  onSavedChange,
  onVerify,
  setup,
  state,
  verifying,
}: EnrollmentDialogProps & Readonly<{ formId: string }>) {
  if (state.step === "intro") {
    return (
      <div className="text-fg-muted flex flex-col gap-3">
        <p>
          Privileged admin changes, such as locking a user or editing a plan,
          ask for a fresh code from an authenticator app. Signing in will also
          ask for one.
        </p>
        <p>
          Install an authenticator app such as Google Authenticator, Microsoft
          Authenticator, 1Password or Authy, then continue to link it to your
          account.
        </p>
      </div>
    );
  }

  if (state.step === "codes") {
    return (
      <RecoveryCodes
        codes={state.codes}
        onSavedChange={onSavedChange}
        saved={state.saved}
      />
    );
  }

  if (state.step !== "scan") return null;

  if (setup.pending) {
    return (
      <div aria-busy="true" className="flex flex-col gap-4">
        <LoadingStatus label="Preparing your authenticator setup" />
        <div aria-hidden="true" className="flex flex-wrap gap-6">
          <Skeleton className="size-[168px]" />
          <div className="flex flex-1 flex-col gap-2.5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (setup.error) return <Alert variant="error">{setup.error}</Alert>;
  if (!setup.data) return null;

  return (
    <ScanAndVerify
      authenticatorUri={setup.data.authenticatorUri}
      formId={formId}
      onVerify={onVerify}
      sharedKey={setup.data.sharedKey}
      verifying={verifying}
    />
  );
}

function EnrollmentFooter({
  formId,
  onBack,
  onDismiss,
  onFinish,
  onStart,
  setup,
  state,
  verifying,
}: EnrollmentDialogProps & Readonly<{ formId: string }>) {
  if (state.step === "intro") {
    return (
      <>
        <Button onClick={onDismiss} variant="secondary">
          Cancel
        </Button>
        <Button onClick={onStart}>Continue</Button>
      </>
    );
  }
  if (state.step === "scan") {
    return (
      <>
        <Button disabled={verifying} onClick={onBack} variant="ghost">
          Back
        </Button>
        {setup.error ? (
          <Button onClick={onStart}>Try again</Button>
        ) : (
          <Button
            disabled={!setup.data}
            form={formId}
            loading={verifying}
            type="submit"
          >
            Verify and continue
          </Button>
        )}
      </>
    );
  }
  if (state.step === "codes") {
    return (
      <Button disabled={!canFinishEnrollment(state)} onClick={onFinish}>
        Finish
      </Button>
    );
  }
  return null;
}

function ScanAndVerify({
  authenticatorUri,
  formId,
  onVerify,
  sharedKey,
  verifying,
}: Readonly<{
  authenticatorUri: string;
  formId: string;
  onVerify: (values: EnrollmentValues) => Promise<string | undefined>;
  sharedKey: string;
  verifying: boolean;
}>) {
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const submitting = useRef(false);
  const form = useValidatedForm(enrollmentSchema, {
    defaultValues: { code: "" },
  });

  async function submit(values: EnrollmentValues) {
    if (submitting.current) return;
    submitting.current = true;
    setError(undefined);
    try {
      const problem = await onVerify(values);
      if (problem) setError(problem);
      form.reset();
    } finally {
      submitting.current = false;
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start gap-6">
        {/* QR codes need a light quiet zone to scan, in both themes. */}
        <div className="shrink-0 rounded-lg bg-white p-2">
          <QRCodeSVG
            aria-label="Authenticator setup QR code"
            role="img"
            size={152}
            value={authenticatorUri}
          />
        </div>
        <div className="flex min-w-[200px] flex-1 flex-col gap-2.5">
          <p className="text-small text-fg-muted">
            Scan the QR code with your authenticator app. Can&apos;t scan? Enter
            this setup key instead. It is shown only in this dialog.
          </p>
          <Panel
            aria-label="Manual setup key"
            className="text-fg px-3 py-2.5 font-mono text-[0.8125rem] break-all"
            role="group"
          >
            {groupSetupKey(sharedKey)}
          </Panel>
          <div>
            <Button
              leadingIcon={<CopyIcon />}
              onClick={() => {
                void navigator.clipboard
                  .writeText(sharedKey)
                  .then(() => setCopied(true));
              }}
              size="sm"
              variant="secondary"
            >
              {copied ? "Copied" : "Copy key"}
            </Button>
            <span aria-live="polite" className="sr-only">
              {copied ? "Setup key copied to the clipboard" : ""}
            </span>
          </div>
        </div>
      </div>
      <ValidatedForm
        className="flex flex-col gap-3"
        form={form}
        id={formId}
        onSubmit={submit}
      >
        {error ? <Alert variant="error">{error}</Alert> : null}
        <ConfirmationCodeField<EnrollmentValues>
          disabled={verifying}
          label="Enter the 6-digit code from the app"
          length={6}
          name="code"
          onComplete={() => void form.handleSubmit(submit)()}
          required
        />
      </ValidatedForm>
    </div>
  );
}

function RecoveryCodes({
  codes,
  onSavedChange,
  saved,
}: Readonly<{
  codes: readonly string[];
  onSavedChange: (saved: boolean) => void;
  saved: boolean;
}>) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <Alert variant="warning">
        Store these somewhere safe. Each code signs you in once if you lose your
        authenticator. You won&apos;t see them again.
      </Alert>
      <ul
        aria-label="Recovery codes"
        className="bg-surface-2 border-border grid grid-cols-2 gap-x-6 gap-y-2.5 rounded-lg border p-4 font-mono text-[0.8125rem]"
      >
        {codes.map((code) => (
          <li className="text-fg tracking-wide" key={code}>
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          leadingIcon={<DownloadIcon />}
          onClick={() => downloadRecoveryCodes(codes)}
          size="sm"
          variant="secondary"
        >
          Download
        </Button>
        <Button
          leadingIcon={<CopyIcon />}
          onClick={() => {
            void navigator.clipboard
              .writeText(codes.join("\n"))
              .then(() => setCopied(true));
          }}
          size="sm"
          variant="secondary"
        >
          {copied ? "Copied" : "Copy all"}
        </Button>
        <span aria-live="polite" className="sr-only">
          {copied ? "Recovery codes copied to the clipboard" : ""}
        </span>
      </div>
      <Checkbox
        checked={saved}
        label="I have saved my recovery codes"
        onChange={(event) => onSavedChange(event.target.checked)}
      />
    </div>
  );
}

function downloadRecoveryCodes(codes: readonly string[]): void {
  const file = new Blob([recoveryCodesFileContents(codes)], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.download = "admin-two-factor-recovery-codes.txt";
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

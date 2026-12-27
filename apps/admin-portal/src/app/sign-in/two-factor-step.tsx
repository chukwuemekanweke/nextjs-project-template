"use client";
import { coordinateAuthentication } from "@/lib/session-fetch";

import {
  ConfirmationCodeField,
  SubmitButton,
  ValidatedForm,
  useValidatedForm,
} from "@template/forms";
import { AuthHeading } from "@template/dashboard-ui";
import { Alert, Button, Chip } from "@template/ui-core";
import { useEffect, useState } from "react";
import { z } from "zod";
import {
  readErrorCode,
  twoFactorFeedback,
  type TwoFactorFeedback,
} from "@/lib/two-factor-feedback";

/*
 * Second sign-in step for MFA-enrolled administrators. The challenge stays in
 * an HttpOnly cookie; this form sends only the code and its method, once per
 * submission, and never retries on its own.
 */

const verificationSchema = z.discriminatedUnion("verificationMethod", [
  z.object({
    code: z.string().regex(/^\d{6}$/, "Enter the six-digit code."),
    verificationMethod: z.literal("authenticator"),
  }),
  z.object({
    code: z
      .string()
      .regex(/^[A-Z0-9]{10}$/, "Enter the complete recovery code."),
    verificationMethod: z.literal("recovery_code"),
  }),
]);

type VerificationValues = z.infer<typeof verificationSchema>;

const EXPIRED: TwoFactorFeedback = twoFactorFeedback(410, undefined);

export function TwoFactorStep({
  expiresAtUtc,
  onAuthenticated,
  onRestart,
}: Readonly<{
  expiresAtUtc: string;
  onAuthenticated: () => void;
  onRestart: () => void;
}>) {
  const [feedback, setFeedback] = useState<TwoFactorFeedback>();
  const form = useValidatedForm<VerificationValues>(verificationSchema, {
    defaultValues: { code: "", verificationMethod: "authenticator" },
  });
  const method = form.watch("verificationMethod");
  const ended = feedback?.restartRequired === true;

  useEffect(() => {
    const remaining = Date.parse(expiresAtUtc) - Date.now();
    const expire = () => setFeedback(EXPIRED);
    if (!Number.isFinite(remaining) || remaining <= 0) {
      const timer = setTimeout(expire, 0);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(expire, Math.min(remaining, 2_147_483_647));
    return () => clearTimeout(timer);
  }, [expiresAtUtc]);

  async function restart() {
    await fetch("/api/auth/session/two-factor", { method: "DELETE" }).catch(
      () => undefined,
    );
    onRestart();
  }

  async function submit(values: VerificationValues) {
    setFeedback(undefined);
    try {
      await coordinateAuthentication(async () => {
        const response = await fetch("/api/auth/session/two-factor", {
          body: JSON.stringify(values),
          headers: { "content-type": "application/json" },
          method: "POST",
        });
        if (!response.ok) {
          setFeedback(
            twoFactorFeedback(response.status, await readErrorCode(response)),
          );
          form.setValue("code", "");
          return;
        }
        onAuthenticated();
      });
    } catch {
      setFeedback(twoFactorFeedback(0, undefined));
    }
  }

  function switchMethod() {
    form.setValue(
      "verificationMethod",
      method === "authenticator" ? "recovery_code" : "authenticator",
    );
    form.setValue("code", "");
    form.clearErrors();
    setFeedback(undefined);
  }

  const heading = (
    <AuthHeading
      description={
        method === "authenticator"
          ? "Enter the 6-digit code from your authenticator app to finish signing in."
          : "Enter one of the recovery codes you saved when you turned on two-factor."
      }
      eyebrow={<Chip>Admin portal</Chip>}
      title="Two-factor verification"
    />
  );

  if (ended) {
    return (
      <>
        {heading}
        <Alert title={feedback.title} variant={feedback.variant}>
          {feedback.message}
        </Alert>
        <Button fullWidth onClick={() => void restart()}>
          Back to sign in
        </Button>
      </>
    );
  }

  return (
    <>
      {heading}
      <ValidatedForm
        className="flex flex-col gap-4"
        form={form}
        onSubmit={submit}
      >
        {feedback ? (
          <Alert title={feedback.title} variant={feedback.variant}>
            {feedback.message}
          </Alert>
        ) : null}
        <input {...form.register("verificationMethod")} type="hidden" />
        <ConfirmationCodeField<VerificationValues>
          autoFocus
          characterSet={method === "authenticator" ? "numeric" : "alphanumeric"}
          disabled={form.formState.isSubmitting}
          groupAfter={method === "recovery_code" ? 5 : undefined}
          key={method}
          label={
            method === "authenticator" ? "Authenticator code" : "Recovery code"
          }
          length={method === "authenticator" ? 6 : 10}
          name="code"
          required
        />
        <SubmitButton fullWidth>
          {form.formState.isSubmitting ? "Verifying…" : "Verify and sign in"}
        </SubmitButton>
      </ValidatedForm>
      <div className="flex flex-col items-start gap-2">
        <Button onClick={switchMethod} size="sm" variant="ghost">
          {method === "authenticator"
            ? "Use a recovery code instead"
            : "Use an authenticator code instead"}
        </Button>
        <Button onClick={() => void restart()} size="sm" variant="ghost">
          Back to sign in
        </Button>
      </div>
    </>
  );
}

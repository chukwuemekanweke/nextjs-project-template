"use client";

import {
  PasswordField,
  SubmitButton,
  TextField,
  ValidatedForm,
  useValidatedForm,
} from "@template/forms";
import { AuthHeading } from "@template/dashboard-ui";
import { Alert, Chip } from "@template/ui-core";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { signInFeedback, type SignInFeedback } from "@/lib/sign-in-feedback";
import { TwoFactorStep } from "./two-factor-step";

const signInSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type SignInValues = z.infer<typeof signInSchema>;

export function SignInForm({ destination }: Readonly<{ destination: string }>) {
  const router = useRouter();
  const [error, setError] = useState<SignInFeedback>();
  /** Set while a second factor is due; the challenge itself is HttpOnly. */
  const [challengeExpiresAtUtc, setChallengeExpiresAtUtc] = useState<string>();
  const form = useValidatedForm(signInSchema, {
    defaultValues: { email: "", password: "" },
  });

  async function submit(values: SignInValues) {
    setError(undefined);

    try {
      const response = await fetch("/api/auth/session", {
        body: JSON.stringify(values),
        headers: { "content-type": "application/json" },
        method: "POST",
      });
      if (!response.ok) {
        setError(signInFeedback(response.status));
        return;
      }
      const result = (await response.json().catch(() => null)) as {
        expiresAtUtc?: unknown;
        status?: unknown;
      } | null;
      if (
        result?.status === "two_factor_required" &&
        typeof result.expiresAtUtc === "string"
      ) {
        form.resetField("password");
        setChallengeExpiresAtUtc(result.expiresAtUtc);
        return;
      }

      enterPortal();
    } catch {
      setError(signInFeedback(0));
    }
  }

  function enterPortal() {
    router.replace(destination);
    router.refresh();
  }

  if (challengeExpiresAtUtc) {
    return (
      <TwoFactorStep
        expiresAtUtc={challengeExpiresAtUtc}
        onAuthenticated={enterPortal}
        onRestart={() => setChallengeExpiresAtUtc(undefined)}
      />
    );
  }

  return (
    <>
      <AuthHeading
        description="Restricted to staff accounts with an assigned administrator role."
        eyebrow={<Chip>Admin portal</Chip>}
        title="Administrator sign in"
      />
      <ValidatedForm
        className="flex flex-col gap-4"
        form={form}
        onSubmit={submit}
      >
        {error ? (
          <Alert title={error.title} variant={error.variant}>
            {error.message}
          </Alert>
        ) : null}
        <TextField<SignInValues>
          autoComplete="email"
          autoFocus
          inputMode="email"
          label="Work email"
          name="email"
          placeholder="you@example.com"
          required
        />
        <PasswordField<SignInValues>
          autoComplete="current-password"
          label="Password"
          name="password"
          required
        />
        <SubmitButton fullWidth>
          {form.formState.isSubmitting ? "Verifying access…" : "Continue"}
        </SubmitButton>
      </ValidatedForm>
    </>
  );
}

"use client";

import {
  PasswordField,
  SubmitButton,
  TextField,
  ValidatedForm,
  useValidatedForm,
} from "@template/forms";
import { useApiQueryClient } from "@template/api-react/query-client";
import { AuthHeading } from "@template/dashboard-ui";
import { Alert, Chip } from "@template/ui-core";
import { useState } from "react";
import { z } from "zod";
import { replaceAfterAdminSignIn } from "@/lib/admin-sign-in-navigation";
import {
  coordinateAuthentication,
  protectAuthenticationContinuation,
  resumePortalSession,
} from "@/lib/session-fetch";
import { signInFeedback, type SignInFeedback } from "@/lib/sign-in-feedback";
import { TwoFactorStep } from "./two-factor-step";

const signInSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type SignInValues = z.infer<typeof signInSchema>;

export function SignInForm({
  destination,
  notice,
}: Readonly<{
  destination: string;
  /** Why the portal ended the previous session, until the next attempt. */
  notice?: SignInFeedback;
}>) {
  const queryClient = useApiQueryClient();
  const [error, setError] = useState<SignInFeedback | undefined>(notice);
  /** Set while a second factor is due; the challenge itself is HttpOnly. */
  const [challengeExpiresAtUtc, setChallengeExpiresAtUtc] = useState<string>();
  const form = useValidatedForm(signInSchema, {
    defaultValues: { email: "", password: "" },
  });

  async function submit(values: SignInValues) {
    setError(undefined);

    try {
      await coordinateAuthentication(async () => {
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
          protectAuthenticationContinuation();
          setChallengeExpiresAtUtc(result.expiresAtUtc);
          return;
        }

        if (result?.status !== "authenticated") {
          setError(signInFeedback(0));
          return;
        }
        enterPortal();
      });
    } catch {
      setError(signInFeedback(0));
    }
  }

  function enterPortal() {
    // Client navigation keeps the query client: drop anything cached for a
    // previous session (permissions, privileged reads) before entering, and
    // forget an ended session's termination state.
    queryClient.clear();
    resumePortalSession();
    // Use a new document request so a protected route prefetched before the
    // cookies were set cannot keep the administrator on the sign-in page.
    replaceAfterAdminSignIn(destination);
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

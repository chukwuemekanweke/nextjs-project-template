"use client";

import {
  AdminStepUpDialog,
  type StepUpSubmission,
} from "@/components/admin-patterns";
import {
  userActionConfirmation,
  type AdminUserDetail,
  type AdminUserIntent,
} from "./users-model";

/**
 * Confirmation for a captured privileged intent: `AdminStepUpDialog`
 * (authenticator code plus required audit reason; the dialog clears the code
 * on close and after a failure). Stateless: the detail screen owns the
 * captured intent, pending state and failure message.
 */
export function UserActionConfirmation({
  error,
  intent,
  onCancel,
  onSubmit,
  open,
  pending,
  user,
}: Readonly<{
  /** Safe failure message from `describeAdminActionFailure`. */
  error: string | null;
  intent: AdminUserIntent;
  onCancel: () => void;
  onSubmit: (stepUp?: StepUpSubmission) => void;
  open: boolean;
  pending: boolean;
  user: Pick<AdminUserDetail, "displayName">;
}>) {
  const copy = userActionConfirmation(intent, user);

  return (
    <AdminStepUpDialog
      action={{ description: copy.description, title: copy.title }}
      confirmLabel={copy.confirmLabel}
      confirmTone={copy.tone}
      description={copy.stepUpDescription ?? ""}
      error={error}
      onCancel={onCancel}
      onSubmit={onSubmit}
      open={open}
      pending={pending}
      reason={{
        hint: "This reason is recorded in the security audit trail.",
        label: "Reason",
        required: true,
      }}
    />
  );
}

"use client";

import { Alert } from "./alert";
import { Button } from "./button";
import { Dialog } from "./dialog";

/** Reusable confirmation and pending/error UX for asynchronous email exports. */
export function ExportRequestDialog({
  description = "The report is generated in the background and sent to your verified email when it is ready. You may leave this page.",
  explanation = "The export uses the filters currently applied to this report. No immediate download will start.",
  confirmLabel = "Request export",
  confirmDisabled = false,
  error,
  onCancel,
  onConfirm,
  open,
  pending = false,
  title = "Request export?",
}: Readonly<{
  description?: string;
  explanation?: string;
  confirmLabel?: string;
  confirmDisabled?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
  open: boolean;
  pending?: boolean;
  title?: string;
}>) {
  return (
    <Dialog
      description={description}
      dismissible={!pending}
      footer={
        <>
          <Button disabled={pending} onClick={onCancel} variant="ghost">
            Cancel
          </Button>
          <Button
            disabled={confirmDisabled}
            loading={pending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
      open={open}
      size="compact"
      title={title}
    >
      <div className="grid gap-3">
        <p className="text-small text-fg-muted">{explanation}</p>
        {error ? <Alert variant="error">{error}</Alert> : null}
      </div>
    </Dialog>
  );
}

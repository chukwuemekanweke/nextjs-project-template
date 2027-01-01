"use client";
import {
  Button,
  ExportRequestDialog,
  MailIcon,
  Alert,
} from "@template/ui-core";
import Link from "next/link";
export function PdfAction({
  kind,
  open,
  pending,
  error,
  result,
  conflict,
  confirm,
  start,
  cancel,
}: {
  kind: "invoice" | "receipt";
  open: boolean;
  pending: boolean;
  error: string | null;
  result: { exportId: string; status: string } | null;
  conflict: boolean;
  confirm: () => void;
  start: () => void;
  cancel: () => void;
}) {
  const queued =
    result?.status === "Pending" || result?.status === "Processing";
  return (
    <div className="grid gap-2 print:hidden">
      <Button
        leadingIcon={<MailIcon />}
        onClick={start}
        size="sm"
        type="button"
        variant="secondary"
      >
        Email PDF
      </Button>
      <ExportRequestDialog
        title={`Email ${kind} PDF?`}
        description="We'll prepare the PDF and send a secure download link to your verified email address. You can leave this page while it's being prepared."
        explanation={
          pending ? "Requesting PDF…" : "No immediate download will start."
        }
        confirmLabel="Request PDF"
        confirmDisabled={conflict}
        open={open}
        pending={pending}
        error={error}
        onConfirm={confirm}
        onCancel={cancel}
      />
      {result ? (
        <div className="max-w-sm" role="status">
          <Alert variant={queued ? "success" : "info"}>
            {queued ? (
              <>
                <strong>PDF requested</strong> We&apos;ll email you a secure
                download link when your document is ready.
              </>
            ) : result.status === "Completed" ? (
              "This PDF was already generated. Check whether the link is still valid."
            ) : result.status === "Failed" ? (
              "This PDF request failed. Request a new PDF."
            ) : result.status === "Expired" ? (
              "This PDF link expired. Request a new PDF."
            ) : (
              "The PDF request status is unavailable."
            )}{" "}
            <Link className="underline" href={`/exports/${result.exportId}`}>
              View export status
            </Link>
          </Alert>
        </div>
      ) : null}
    </div>
  );
}

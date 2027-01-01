"use client";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LoadingStatus,
} from "@template/ui-core";
import Link from "next/link";

export function ExportDownload({
  authorized,
  redemption,
}: {
  authorized: boolean;
  redemption: {
    report?: {
      exportType: string;
      status: string;
      failureCode?: string | null;
      fileName: string | null;
      recordCount: number | null;
    };
    validExportId: boolean;
    downloading: boolean;
    downloadError: string | null;
    downloadRejection: number | null;
    expiredAtClock: boolean;
    unavailable: boolean;
    download: () => Promise<void>;
    retryStatus: () => Promise<void>;
    isError: boolean;
    isPending: boolean;
    isFetching: boolean;
  };
}) {
  const {
    report,
    validExportId,
    downloading,
    downloadError,
    downloadRejection,
    expiredAtClock,
    unavailable,
    download,
    retryStatus,
    isError,
    isPending,
    isFetching,
  } = redemption;
  const audit = report?.exportType === "AdministrativeAudit";
  const label =
    report?.exportType === "InvoicePdf"
      ? "Invoice PDF"
      : report?.exportType === "ReceiptPdf"
        ? "Receipt PDF"
        : "Export download";
  const source = audit ? "audit history" : "the original document page";
  return (
    <section className="mx-auto grid w-full max-w-2xl gap-5">
      <Card>
        <CardHeader>
          <CardTitle>
            {authorized && !downloadRejection ? label : "Export download"}
          </CardTitle>
          <CardDescription>
            Exports are private, time-limited, and available only to the person
            who requested them.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {downloadError ? (
            <Alert variant="error">{downloadError}</Alert>
          ) : null}
          {!validExportId ? (
            <Alert variant="error">
              This export link is malformed or unavailable.
            </Alert>
          ) : isPending ? (
            <LoadingStatus label="Checking export status" />
          ) : isError ? (
            <>
              <Alert variant="error">
                {unavailable
                  ? "This export is unavailable or you are not allowed to access it."
                  : "The export status could not be loaded. Try again."}
              </Alert>
              {!unavailable ? (
                <Button loading={isFetching} onClick={() => void retryStatus()}>
                  Retry status
                </Button>
              ) : null}
            </>
          ) : downloadRejection === 401 ? (
            <Alert variant="error">Sign in again to access this export.</Alert>
          ) : !authorized || downloadRejection === 403 ? (
            <Alert variant="error">
              You are no longer authorized to download this export.
            </Alert>
          ) : downloadRejection === 404 ? (
            <Alert variant="error">This export is no longer available.</Alert>
          ) : downloadRejection === 410 || expiredAtClock ? (
            <Alert variant="warning">
              This export has expired. Request a new export from {source}.
            </Alert>
          ) : downloadRejection === 409 ? (
            <Alert variant="info">
              This export is not ready. Retry its status before downloading.
            </Alert>
          ) : report?.status === "Pending" ||
            report?.status === "Processing" ? (
            <Alert variant="info">
              {report.status === "Pending"
                ? "Your export is queued."
                : "Your export is being generated."}{" "}
              You may leave this page; the ready email will bring you back here.
            </Alert>
          ) : report?.status === "Failed" ? (
            <Alert variant="error">
              The export could not be generated. Request a new export from{" "}
              {source}.
              {report.failureCode ? (
                <span className="block break-all">
                  Error reference: {report.failureCode}
                </span>
              ) : null}
            </Alert>
          ) : report?.status === "Expired" ? (
            <Alert variant="warning">
              This export has expired. Request a new export from {source}.
            </Alert>
          ) : report?.status === "Completed" ? (
            <>
              <Alert variant="success">Your export is ready.</Alert>
              <dl className="text-small grid gap-2 sm:grid-cols-2">
                <div>
                  <dt className="text-fg-muted">File</dt>
                  <dd className="text-fg font-medium">
                    {report.fileName ?? "Export file"}
                  </dd>
                </div>
                {audit ? (
                  <div>
                    <dt className="text-fg-muted">Records</dt>
                    <dd className="text-fg font-medium">
                      {report.recordCount?.toLocaleString() ?? "Not reported"}
                    </dd>
                  </div>
                ) : null}
              </dl>
              <div className="flex flex-wrap gap-3">
                <Button loading={downloading} onClick={() => void download()}>
                  {audit ? "Download export" : "Download PDF"}
                </Button>
                {audit ? (
                  <Button asChild variant="secondary">
                    <Link href="/audit">Back to audit history</Link>
                  </Button>
                ) : null}
              </div>
            </>
          ) : (
            <Alert variant="error">
              This export has an unsupported status.
            </Alert>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

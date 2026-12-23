"use client";

import { isApiError, isUuid } from "@template/api-client";
import { useExport } from "@template/api-react/exports";
import { useApiClient } from "@template/api-react/query-client";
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
import { useRef, useState } from "react";
import { supportReference } from "@/components/admin-patterns";

function downloadFailure(status: number): string {
  switch (status) {
    case 401:
      return "Your session could not be restored. Sign in again to continue from this export page.";
    case 403:
      return "You are no longer authorized to download this export.";
    case 404:
      return "This export is no longer available.";
    case 409:
      return "This export is not ready yet. Its status has been refreshed.";
    case 410:
      return "This export has expired. Request a new export from audit history.";
    case 429:
      return "Too many download attempts were made. Wait a moment and try again.";
    default:
      return status >= 500
        ? "The download service is temporarily unavailable. Try again."
        : "The export could not be downloaded. Try again.";
  }
}

export function ExportRedemption({ exportId }: Readonly<{ exportId: string }>) {
  const query = useExport(exportId);
  const { exports } = useApiClient();
  const report = query.data;
  const validExportId = isUuid(exportId);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const unavailable =
    isApiError(query.error) &&
    [401, 403, 404, 410].includes(query.error.status ?? 0);

  async function download() {
    if (inFlight.current || !validExportId) return;
    inFlight.current = true;
    setDownloading(true);
    setDownloadError(null);
    try {
      const reply = await exports.getDownloadDestination({ exportId });
      const destination =
        typeof reply.location === "string" ? URL.parse(reply.location) : null;
      if (
        destination?.protocol !== "https:" ||
        destination.username ||
        destination.password
      ) {
        setDownloadError(
          "The download service returned an invalid response. Try again.",
        );
        return;
      }
      window.location.assign(destination.href);
    } catch (error) {
      if (isApiError(error) && error.status !== undefined) {
        setDownloadError(
          downloadFailure(error.status) + supportReference(error),
        );
        if (error.status === 409) void query.refetch();
      } else {
        setDownloadError(
          "The download could not be started. Check your connection and try again.",
        );
      }
    } finally {
      inFlight.current = false;
      setDownloading(false);
    }
  }

  return (
    <section className="mx-auto grid w-full max-w-2xl gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Export download</CardTitle>
          <CardDescription>
            Exports are private, time-limited, and available only to the
            administrator who requested them.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {downloadError ? (
            <Alert variant="error">{downloadError}</Alert>
          ) : null}
          {!validExportId ? (
            <Alert variant="error">
              This export link is malformed or unavailable. Return to audit
              history and open a valid export link.
            </Alert>
          ) : query.isPending ? (
            <LoadingStatus label="Checking export status" />
          ) : query.isError ? (
            <>
              <Alert variant="error">
                {unavailable
                  ? "This export is unavailable or you are not allowed to access it."
                  : "The export status could not be loaded. Try again."}
              </Alert>
              {!unavailable ? (
                <Button
                  loading={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  Retry status
                </Button>
              ) : null}
            </>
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
              The export could not be generated
              {report.failureCode ? ` (${report.failureCode})` : ""}. Request a
              new export from the report page.
            </Alert>
          ) : report?.status === "Expired" ? (
            <Alert variant="warning">
              This export has expired. Request a new export from the report
              page.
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
                <div>
                  <dt className="text-fg-muted">Records</dt>
                  <dd className="text-fg font-medium">
                    {report.recordCount?.toLocaleString() ?? "Not reported"}
                  </dd>
                </div>
              </dl>
              <div className="flex flex-wrap gap-3">
                <Button loading={downloading} onClick={() => void download()}>
                  Download export
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/audit">Back to audit history</Link>
                </Button>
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

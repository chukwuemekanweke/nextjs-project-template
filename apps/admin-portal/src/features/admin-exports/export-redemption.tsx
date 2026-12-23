"use client";

import { isApiError } from "@template/api-client";
import { useExport } from "@template/api-react/exports";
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

export function ExportRedemption({ exportId }: Readonly<{ exportId: string }>) {
  const query = useExport(exportId);
  const report = query.data;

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
          {query.isPending ? (
            <LoadingStatus label="Checking export status" />
          ) : query.isError ? (
            <Alert variant="error">
              {isApiError(query.error) &&
              (query.error.kind === "forbidden" || query.error.status === 404)
                ? "This export is unavailable or you are not allowed to access it."
                : "The export status could not be loaded. Try again."}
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
                <Button asChild>
                  <a href={`/api/v1/exports/${exportId}/download`}>
                    Download export
                  </a>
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

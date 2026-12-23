"use client";

import { isApiError, isUuid } from "@template/api-client";
import { useExport } from "@template/api-react/exports";
import { useCurrentPermissions } from "@template/api-react/authentication";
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
import { useEffect, useRef, useState } from "react";
import { supportReference } from "@/components/admin-patterns";

const MAX_TIMEOUT_MS = 2_147_483_647;

function downloadFailure(status: number, retryAfter?: string): string {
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
      return /^\d{1,6}$/.test(retryAfter ?? "")
        ? `Too many download attempts were made. Try again in ${retryAfter} seconds.`
        : "Too many download attempts were made. Wait a moment and try again.";
    default:
      return status >= 500
        ? "The download service is temporarily unavailable. Try again."
        : "The export could not be downloaded. Try again.";
  }
}

export function ExportRedemption({ exportId }: Readonly<{ exportId: string }>) {
  const query = useExport(exportId);
  const permissions = useCurrentPermissions({ enabled: false });
  const { exports } = useApiClient();
  const report = query.data;
  const validExportId = isUuid(exportId);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadRejection, setDownloadRejection] = useState<
    403 | 404 | 409 | 410 | null
  >(null);
  const [expiredExpiry, setExpiredExpiry] = useState<string | null>(null);
  const inFlight = useRef(false);
  const revalidatedExpiry = useRef<string | null>(null);
  const unavailable =
    isApiError(query.error) &&
    [401, 403, 404, 410].includes(query.error.status ?? 0);
  const auditPermissionRemoved =
    report?.exportType === "AdministrativeAudit" &&
    permissions.data?.isAdminPortalEligible === true &&
    !permissions.data.permissions.includes("audit.export");
  const expiredAtClock =
    report?.status === "Completed" &&
    report.expiresAtUtc !== null &&
    report.expiresAtUtc === expiredExpiry;
  const refetchStatus = query.refetch;

  useEffect(() => {
    if (report?.status !== "Completed" || !report.expiresAtUtc) {
      return;
    }
    const expiresAt = Date.parse(report.expiresAtUtc);
    if (!Number.isFinite(expiresAt)) return;
    const expire = () => {
      setExpiredExpiry(report.expiresAtUtc);
      if (revalidatedExpiry.current !== report.expiresAtUtc) {
        revalidatedExpiry.current = report.expiresAtUtc;
        void refetchStatus();
      }
    };
    let timeout: number | undefined;
    const schedule = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        expire();
        return;
      }
      timeout = window.setTimeout(
        schedule,
        Math.min(remaining, MAX_TIMEOUT_MS),
      );
    };
    schedule();
    return () => window.clearTimeout(timeout);
  }, [refetchStatus, report?.expiresAtUtc, report?.status]);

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
        const rejected = [403, 404, 409, 410].includes(error.status);
        setDownloadError(
          rejected
            ? null
            : downloadFailure(error.status, error.retryAfter) +
                supportReference(error),
        );
        if (rejected) {
          setDownloadRejection(error.status as 403 | 404 | 409 | 410);
        }
        if (error.status === 409) {
          const refreshed = await query.refetch();
          if (!refreshed.isError) {
            setDownloadRejection(null);
            setDownloadError(null);
          }
        }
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

  async function retryStatus() {
    const refreshed = await query.refetch();
    if (!refreshed.isError && downloadRejection === 409) {
      setDownloadRejection(null);
      setDownloadError(null);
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
                  onClick={() => void retryStatus()}
                >
                  Retry status
                </Button>
              ) : null}
            </>
          ) : auditPermissionRemoved || downloadRejection === 403 ? (
            <Alert variant="error">
              You are no longer authorized to download this export.
            </Alert>
          ) : downloadRejection === 404 ? (
            <Alert variant="error">This export is no longer available.</Alert>
          ) : downloadRejection === 410 || expiredAtClock ? (
            <Alert variant="warning">
              This export has expired. Request a new export from audit history.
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

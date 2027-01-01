"use client";

import { isApiError, isUuid } from "@template/api-client";
import { useExport } from "./exports.hooks";
import { useApiClient } from "../query-client/api-provider";
import { useEffect, useRef, useState } from "react";

const MAX_TIMEOUT_MS = 2_147_483_647;

function downloadFailure(status: number, retryAfter?: string): string {
  switch (status) {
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

export function useExportRedemption(
  exportId: string,
  supportReference: (error: unknown) => string = () => "",
) {
  const query = useExport(exportId);
  const { exports } = useApiClient();
  const report = query.data;
  const validExportId = isUuid(exportId);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadRejection, setDownloadRejection] = useState<
    401 | 403 | 404 | 409 | 410 | null
  >(null);
  const [expiredExpiry, setExpiredExpiry] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => inFlight.current?.abort(), []);
  const revalidatedExpiry = useRef<string | null>(null);
  const unavailable =
    isApiError(query.error) &&
    [401, 403, 404, 410].includes(query.error.status ?? 0);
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
    if (
      inFlight.current ||
      !validExportId ||
      report?.status !== "Completed" ||
      downloadRejection
    )
      return;
    if (report.expiresAtUtc && Date.parse(report.expiresAtUtc) <= Date.now()) {
      setExpiredExpiry(report.expiresAtUtc);
      await refetchStatus();
      return;
    }
    const controller = new AbortController();
    inFlight.current = controller;
    setDownloading(true);
    setDownloadError(null);
    try {
      const reply = await exports.getDownloadDestination(
        { exportId },
        controller.signal,
      );
      if (controller.signal.aborted) return;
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
      if (controller.signal.aborted) return;
      if (isApiError(error) && error.status !== undefined) {
        const rejected = [401, 403, 404, 409, 410].includes(error.status);
        setDownloadError(
          rejected
            ? null
            : downloadFailure(error.status, error.retryAfter) +
                supportReference(error),
        );
        if (rejected) {
          setDownloadRejection(error.status as 401 | 403 | 404 | 409 | 410);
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
      inFlight.current = null;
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

  return {
    report: query.isError ? undefined : report,
    validExportId,
    downloading,
    downloadError,
    downloadRejection,
    expiredAtClock,
    unavailable,
    download,
    retryStatus,
    isError: query.isError,
    isPending: query.isPending,
    isFetching: query.isFetching,
  };
}

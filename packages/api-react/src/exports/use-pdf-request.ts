"use client";
import { isApiError } from "@template/api-client";
import type { FinancialDocumentExportAcceptedResponse } from "@template/api-client/exports";
import { useRef, useState, useEffect } from "react";

function requestError(error: unknown) {
  if (isApiError(error)) {
    if (error.code === "financial_document_export_verified_email_required")
      return "A verified email address is required. Verify your account email before requesting a PDF.";
    switch (error.status) {
      case 400:
        return "The document or request identifier is invalid. Reopen the document.";
      case 401:
        return "Sign in again to request this PDF.";
      case 403:
        return "You no longer have permission to export this document.";
      case 404:
        return "This document is unavailable or cannot be exported.";
      case 409:
        return "This request key was already used. Cancel and start a new request.";
      case 429:
        return /^\d{1,6}$/.test(error.retryAfter ?? "")
          ? `Too many requests. Try again in ${error.retryAfter} seconds.`
          : "Too many requests. Wait a moment and retry.";
    }
  }
  return "We couldn't confirm the request. Check your connection and retry with the same request key.";
}

type PdfInput = {
  kind: "invoice" | "receipt";
  id: string;
  key: string;
  signal: AbortSignal;
};
/** Mount keyed by document and portal. Only a confirmed result or a definitive
 * key conflict retires a submitted key. Closing after a timeout keeps it. */
export function usePdfRequest(
  kind: PdfInput["kind"],
  id: string,
  submit: (input: PdfInput) => Promise<FinancialDocumentExportAcceptedResponse>,
) {
  const key = useRef<string | null>(null);
  const flight = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [result, setResult] =
    useState<FinancialDocumentExportAcceptedResponse | null>(null);
  useEffect(() => () => flight.current?.abort(), []);
  async function confirm() {
    if (flight.current || conflict || !open) return;
    const controller = new AbortController();
    flight.current = controller;
    setPending(true);
    setError(null);
    try {
      key.current ??= crypto.randomUUID();
      const accepted = await submit({
        kind,
        id,
        key: key.current,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      key.current = null;
      setResult(accepted);
      setOpen(false);
    } catch (error) {
      if (controller.signal.aborted) return;
      setConflict(isApiError(error) && error.status === 409);
      setError(requestError(error));
    } finally {
      flight.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }
  return {
    kind,
    open,
    pending,
    error,
    result,
    conflict,
    confirm,
    start() {
      setResult(null);
      setOpen(true);
    },
    cancel() {
      if (flight.current) return;
      if (conflict) {
        key.current = null;
        setConflict(false);
        setError(null);
      }
      setOpen(false);
    },
  };
}

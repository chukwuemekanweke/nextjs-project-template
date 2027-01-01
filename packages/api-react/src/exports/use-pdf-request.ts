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
type Attempt = { key: string; controller?: AbortController };

export function createPdfRequestSession() {
  const attempts = new Map<string, Attempt>();
  return {
    attempts,
    clear() {
      for (const attempt of attempts.values()) attempt.controller?.abort();
      attempts.clear();
    },
  };
}

/** Mount keyed by document and portal. Only a confirmed result or a definitive
 * key conflict retires a submitted key. Closing after a timeout keeps it. */
export function usePdfRequest(
  { attempts }: ReturnType<typeof createPdfRequestSession>,
  kind: PdfInput["kind"],
  id: string,
  submit: (input: PdfInput) => Promise<FinancialDocumentExportAcceptedResponse>,
) {
  const scope = kind + ":" + id.toLowerCase();
  const current = () => attempts.get(scope);
  const flight = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Attempt | null>(null);
  const [result, setResult] =
    useState<FinancialDocumentExportAcceptedResponse | null>(null);
  useEffect(() => () => flight.current?.abort(), []);
  async function confirm() {
    if (flight.current || conflict || !open) return;
    const previous = current();
    if (previous?.controller && !previous.controller.signal.aborted) return;
    const controller = new AbortController();
    const attempt: Attempt = {
      key: previous?.key ?? crypto.randomUUID(),
      controller,
    };
    attempts.set(scope, attempt);
    flight.current = controller;
    setPending(true);
    setError(null);
    try {
      const accepted = await submit({
        kind,
        id,
        key: attempt.key,
        signal: controller.signal,
      });
      if (controller.signal.aborted || current() !== attempt) return;
      attempts.delete(scope);
      setResult(accepted);
      setOpen(false);
    } catch (error) {
      if (controller.signal.aborted || current() !== attempt) return;
      setConflict(isApiError(error) && error.status === 409 ? attempt : null);
      setError(requestError(error));
    } finally {
      flight.current = null;
      if (!controller.signal.aborted) setPending(false);
      attempt.controller = undefined;
    }
  }
  return {
    kind,
    open,
    pending,
    error,
    result,
    conflict: !!conflict,
    confirm,
    start() {
      setResult(null);
      setOpen(true);
    },
    cancel() {
      if (flight.current) return;
      if (conflict) {
        if (current() === conflict) attempts.delete(scope);
        setConflict(null);
        setError(null);
      }
      setOpen(false);
    },
  };
}

import { createPdfRequestSession } from "@template/api-react/exports";
import { signInPathWithNotice } from "./auth-feedback";
import {
  type SessionLogoutResult,
  isLogoutConfirmed,
  readSessionLogoutResult,
} from "@template/api-client/authentication";

export const pdfRequests = createPdfRequestSession();

const SESSION_PATH = "/api/auth/session";
const SIGN_IN_PATH = "/sign-in";

export interface PrivateDataHandlers {
  cancelPrivateRequests: () => Promise<unknown>;
  clearPrivateData: () => void;
}

export interface PortalLogoutOptions extends Partial<PrivateDataHandlers> {
  beginTermination?: () => Promise<void>;
  fetch?: typeof globalThis.fetch;
  redirect?: (href: string) => void;
  signInDestination?: string;
  coordinateLogout?: (
    logout?: () => Promise<SessionLogoutResult | undefined>,
  ) => Promise<SessionLogoutResult | undefined>;
  ownsTermination?: () => boolean;
  replacement?: boolean;
  skipBffLogout?: boolean;
}

interface Termination {
  destination?: string;
  promise: Promise<void>;
}

let registeredPrivateData: PrivateDataHandlers | undefined;
let activeTermination: Termination | undefined;
const terminationListeners = new Set<() => void>();

export function registerPrivateData(handlers: PrivateDataHandlers): () => void {
  registeredPrivateData = handlers;
  return () => {
    if (registeredPrivateData === handlers) registeredPrivateData = undefined;
  };
}

export function isPortalSessionTerminating(): boolean {
  return activeTermination !== undefined;
}

export function subscribePortalSessionTermination(
  listener: () => void,
): () => void {
  terminationListeners.add(listener);
  return () => terminationListeners.delete(listener);
}

function notifyTerminationListeners(): void {
  for (const listener of terminationListeners) listener();
}

export function resetPortalSessionTermination(): void {
  // Authentication may replace an account without a full page reload.
  pdfRequests.clear();
  if (!activeTermination) return;
  activeTermination = undefined;
  notifyTerminationListeners();
}

/** One User Portal termination path for logout, revocation and refresh expiry. */
export function logoutPortalSession(
  options: PortalLogoutOptions = {},
): Promise<void> {
  if (activeTermination && !options.replacement) {
    activeTermination.destination ??= options.signInDestination;
    return activeTermination.promise;
  }
  const termination: Termination = {
    destination: options.signInDestination,
    promise: Promise.resolve(),
  };
  activeTermination = termination;
  pdfRequests.clear();
  termination.promise = performLogout(termination, options);
  notifyTerminationListeners();
  return termination.promise;
}

async function performLogout(
  termination: Termination,
  {
    beginTermination = () => Promise.resolve(),
    cancelPrivateRequests = registeredPrivateData?.cancelPrivateRequests,
    clearPrivateData = registeredPrivateData?.clearPrivateData,
    fetch: suppliedFetch = globalThis.fetch.bind(globalThis),
    redirect = (href) => window.location.assign(href),
    skipBffLogout = false,
    ownsTermination = () => true,
    coordinateLogout = (logout) => logout?.() ?? Promise.resolve(undefined),
    replacement = false,
  }: PortalLogoutOptions,
): Promise<void> {
  let refreshSettled: Promise<void>;
  try {
    refreshSettled = beginTermination();
  } catch {
    refreshSettled = Promise.resolve();
  }
  try {
    await cancelPrivateRequests?.();
  } catch {
    // Private cleanup continues even if cancellation fails.
  }
  await refreshSettled.catch(() => undefined);

  const current = () => activeTermination === termination && ownsTermination();
  if (!current()) return;
  const result = replacement
    ? undefined
    : await coordinateLogout(
        skipBffLogout
          ? undefined
          : async () => {
              if (!current()) return undefined;
              try {
                const response = await suppliedFetch(SESSION_PATH, {
                  credentials: "same-origin",
                  method: "DELETE",
                });
                return await readSessionLogoutResult(response);
              } catch {
                return undefined;
              }
            },
      ).catch(() => undefined);
  if (!current()) return;
  const confirmed = result && isLogoutConfirmed(result);
  try {
    clearPrivateData?.();
  } finally {
    if (current())
      redirect(
        replacement
          ? window.location.href
          : confirmed
            ? (termination.destination ?? SIGN_IN_PATH)
            : signInPathWithNotice(
                result ? "backend_unconfirmed" : "sign_out_unconfirmed",
                termination.destination,
              ),
      );
  }
}

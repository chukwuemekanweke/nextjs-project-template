import { createPdfRequestSession } from "@template/api-react/exports";
import {
  signInPathWithNotice,
  type SignInNoticeReason,
} from "./sign-in-feedback";
import {
  type SessionLogoutResult,
  isLogoutConfirmed,
  readSessionLogoutResult,
} from "@template/api-client/authentication";

export const pdfRequests = createPdfRequestSession();

const SESSION_PATH = "/api/auth/session";
const SIGN_IN_PATH = "/sign-in";

export interface PrivateDataHandlers {
  /** Cancels outstanding private reads (the query client's queries). */
  cancelPrivateRequests: () => Promise<unknown>;
  /** Drops cached private data (the query client's cache). */
  clearPrivateData: () => void;
}

export interface PortalLogoutOptions extends Partial<PrivateDataHandlers> {
  /**
   * Stops browser session refreshes and replays, and settles once a refresh
   * already in flight has delivered its cookies (`BffSession`'s
   * `beginTermination`). Awaited before the BFF logout clears the cookies.
   */
  beginTermination?: () => Promise<void>;
  fetch?: typeof globalThis.fetch;
  /** Why the portal ended the session, shown on the sign-in page. */
  reason?: SignInNoticeReason;
  redirect?: (href: string) => void;
  /**
   * Where to sign in again when no `reason` applies: a session expiry passes
   * sign-in with the current location as `returnTo` (validated by sign-in).
   */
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
  reason?: SignInNoticeReason;
}

let registeredPrivateData: PrivateDataHandlers | undefined;
let activeTermination: Termination | undefined;
const terminationListeners = new Set<() => void>();

/**
 * Registers how to cancel and clear private data (the shell's query client)
 * for terminations that start outside React, such as a `session_inactive`
 * answer seen by `sessionFetch`. Returns the unregister function.
 */
export function registerPrivateData(handlers: PrivateDataHandlers): () => void {
  registeredPrivateData = handlers;
  return () => {
    if (registeredPrivateData === handlers) registeredPrivateData = undefined;
  };
}

/** Whether this page is ending its session (it stays so until sign-in). */
export function isPortalSessionTerminating(): boolean {
  return activeTermination !== undefined;
}

/** For `useSyncExternalStore`: notified when termination begins or resets. */
export function subscribePortalSessionTermination(
  listener: () => void,
): () => void {
  terminationListeners.add(listener);
  return () => {
    terminationListeners.delete(listener);
  };
}

function notifyTerminationListeners() {
  for (const listener of terminationListeners) {
    try {
      listener();
    } catch {
      // One listener must not stop the others or the termination.
    }
  }
}

/**
 * Forgets an ended session once a new one is authenticated (sign-in), so
 * termination never carries into it. Normally the final redirect reloads
 * the page and this state with it; this covers a page kept in memory.
 */
export function resetPortalSessionTermination(): void {
  // Authentication may replace an account without a full page reload.
  pdfRequests.clear();
  if (!activeTermination) return;
  activeTermination = undefined;
  notifyTerminationListeners();
}

/**
 * The one Admin Portal session termination workflow, for every trigger:
 * sign-out, eligibility revoked, `403 session_inactive`, a failed refresh
 * and a retried request that is still unauthenticated. Concurrent triggers
 * share one operation (one BFF logout, one redirect); a later trigger with a
 * `reason` still decides the sign-in notice. The steps:
 *
 * 1. Mark the session terminating (synchronously) and stop browser
 *    refreshes and replays (`beginTermination`).
 * 2. Cancel private reads (a failure does not stop termination).
 * 3. Wait for a refresh already in flight, so its cookies cannot land after
 *    the logout clears them.
 * 4. BFF logout, which ends the backend session and clears the HttpOnly
 *    cookies. If it fails the cookies may remain: sign-in then says sign-out
 *    was not confirmed instead of claiming it succeeded.
 * 5. Clear cached private data, then open sign-in (a full page load).
 *
 * The termination stays latched until `resetPortalSessionTermination`, so a
 * late trigger cannot start a second logout or redirect.
 */
export function logoutPortalSession(
  options: PortalLogoutOptions = {},
): Promise<void> {
  if (activeTermination && !options.replacement) {
    activeTermination.reason ??= options.reason;
    activeTermination.destination ??= options.signInDestination;
    return activeTermination.promise;
  }
  const termination: Termination = {
    destination: options.signInDestination,
    promise: Promise.resolve(),
    reason: options.reason,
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
    // Continue with logout even when an active query cannot be cancelled.
  }

  try {
    await refreshSettled;
  } catch {
    // Never rejects in practice; termination must go on regardless.
  }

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
  } catch {
    // Navigation below discards the page's memory regardless.
  } finally {
    if (current())
      redirect(
        replacement
          ? window.location.href
          : terminationDestination(termination, !!confirmed, !!result),
      );
  }
}

function terminationDestination(
  { destination, reason }: Termination,
  signedOut: boolean,
  localCleanup: boolean,
): string {
  if (reason && !signedOut)
    return signInPathWithNotice(
      localCleanup
        ? "admin_revoked_backend_unconfirmed"
        : "admin_revoked_logout_unconfirmed",
    );
  if (reason) return signInPathWithNotice(reason);
  if (!signedOut) {
    return signInPathWithNotice(
      localCleanup ? "backend_unconfirmed" : "sign_out_unconfirmed",
      destination,
    );
  }
  return destination ?? SIGN_IN_PATH;
}

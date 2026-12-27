"use client";
import { isPublicPath } from "./public-paths";

import {
  createBffSession,
  isSessionAuthenticationFailure,
  isSessionRevocation,
  type BrowserLocation,
} from "@template/api-client/browser";
import {
  logoutPortalSession,
  resetPortalSessionTermination,
  type PortalLogoutOptions,
} from "./logout";

const AUTHENTICATION_PATH_PREFIX = "/api/auth/";
const SESSION_PATH = "/api/auth/session";
const SIGN_IN_PATH = "/sign-in";
const COORDINATION_SCOPE = "user-portal";

export interface PortalSessionFetchOptions {
  fetch?: typeof globalThis.fetch;
  getLocation?: () => BrowserLocation;
  redirect?: (href: string) => void;
}

export type PortalTerminationOptions = Pick<
  PortalLogoutOptions,
  "cancelPrivateRequests" | "clearPrivateData"
>;

export function createPortalSession(options: PortalSessionFetchOptions = {}) {
  const {
    fetch = globalThis.fetch.bind(globalThis),
    getLocation = () => window.location,
    redirect = (href) => window.location.assign(href),
  } = options;
  const terminate = (
    termination: PortalTerminationOptions & { signInDestination?: string } = {},
  ) =>
    logoutPortalSession({
      ...termination,
      beginTermination: () => session.beginTermination(),
      coordinateLogout: session.coordinateLogout,
      ownsTermination: session.ownsTermination,
      fetch,
      redirect,
    });
  const session = createBffSession({
    authenticationPathPrefix: AUTHENTICATION_PATH_PREFIX,
    coordinationScope: COORDINATION_SCOPE,
    fetch,
    getLocation,
    onSessionExpired: (signInDestination) => terminate({ signInDestination }),
    onLifecycleReplaced: () => {
      if (isPublicPath(getLocation().pathname)) {
        session.adopt();
        resetPortalSessionTermination();
        return;
      }
      void logoutPortalSession({ replacement: true, redirect });
    },
    onRemoteTermination: (signInDestination) => {
      if (isPublicPath(getLocation().pathname)) return;
      return logoutPortalSession({
        coordinateLogout: session.coordinateLogout,
        ownsTermination: session.ownsTermination,
        fetch,
        redirect,
        signInDestination,
        skipBffLogout: true,
      });
    },
    redirect,
    sessionPath: SESSION_PATH,
    shouldExpireResponse: isSessionRevocation,
    shouldRefreshResponse: isSessionAuthenticationFailure,
    signInPath: SIGN_IN_PATH,
  });
  if (typeof window !== "undefined" && !isPublicPath(getLocation().pathname)) {
    session.reconcile();
  }
  return {
    protectContinuation: session.protectContinuation,
    fetch: session.fetch,
    authenticate: session.authenticate,
    resume() {
      session.resume();
      resetPortalSessionTermination();
    },
    terminate,
  };
}

export function createPortalSessionFetch(
  options: PortalSessionFetchOptions = {},
): typeof globalThis.fetch {
  return createPortalSession(options).fetch;
}

const portalSession = createPortalSession();
export const sessionFetch = portalSession.fetch;
export const terminatePortalSession = portalSession.terminate;
export const resumePortalSession = portalSession.resume;
export const coordinateAuthentication = portalSession.authenticate;
export const protectAuthenticationContinuation =
  portalSession.protectContinuation;

import { TENANT_ID_HEADER } from "@template/api-client";
import {
  createSignInRedirectUrl,
  createSessionRefreshCoordinator,
  hasActiveAccessToken,
  refreshSession,
  resolveRouteSession,
  type RefreshSessionMutationResponse,
} from "@template/api-client/authentication";
import {
  createForwardedRequestHeaders,
  createServerApiClient,
} from "@template/api-client/server";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { serverEnv } from "@/config/server-env";
import { isAdminPortalAccessToken } from "@/lib/admin-admission";
import { logoutRejectedAdminSession } from "@/lib/admin-session-authorization";
import {
  ACCESS_TOKEN_COOKIE,
  clearSessionCookies,
  REFRESH_TOKEN_COOKIE,
  setSessionCookies,
} from "@/lib/session-cookies";

const SIGN_IN_PATH = "/sign-in";
const coordinateSessionRefresh =
  createSessionRefreshCoordinator<RefreshSessionMutationResponse>();

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === SIGN_IN_PATH) {
    return NextResponse.next();
  }

  const client = createServerApiClient({
    baseUrl: serverEnv.API_BASE_URL,
    defaultCache: "no-store",
    defaultHeaders: {
      [TENANT_ID_HEADER]: serverEnv.TENANT_ID,
      ...createForwardedRequestHeaders(request.headers),
    },
  });
  // Admission (any seeded administrative role) is checked on the existing
  // access token and again on every refreshed one; the backend still
  // authorizes each request from current role membership.
  const resolution = await resolveRouteSession({
    accessToken: request.cookies.get(ACCESS_TOKEN_COOKIE)?.value,
    isAccessTokenValid: (accessToken) =>
      hasActiveAccessToken(accessToken) &&
      isAdminPortalAccessToken(accessToken),
    refreshSession: (refreshToken) =>
      coordinateSessionRefresh(refreshToken, async () => {
        const session = await refreshSession(client, { refreshToken });
        if (!isAdminPortalAccessToken(session.accessToken)) {
          await logoutRejectedAdminSession(client, session.accessToken);
          throw new Error("Admin access required.");
        }
        return session;
      }),
    refreshToken: request.cookies.get(REFRESH_TOKEN_COOKIE)?.value,
  });

  if (resolution.status === "active") {
    return NextResponse.next();
  }
  if (resolution.status === "refreshed") {
    const response = NextResponse.next();
    setSessionCookies(response, resolution.session);
    return response;
  }

  const response = NextResponse.redirect(
    createSignInRedirectUrl(request.nextUrl, SIGN_IN_PATH),
  );
  clearSessionCookies(response);
  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|images|favicon.ico|robots.txt|sitemap.xml).*)",
  ],
};

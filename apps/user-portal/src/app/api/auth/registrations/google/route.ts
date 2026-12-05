import { signUpWithGoogle } from "@template/api-client/authentication";
import { isApiError } from "@template/api-client";
import { NextResponse } from "next/server";
import { apiRouteError, bffProblem } from "@/lib/api-route-error";
import {
  isTerminalGoogleFlowCode,
  safeGoogleSessionResponse,
} from "@/lib/google-bff";
import {
  clearGoogleFlowCookie,
  getGoogleFlowToken,
} from "@/lib/google-flow-cookies";
import { createAppServerApiClient } from "@/lib/server-api";
import { setSessionCookies } from "@/lib/session-cookies";

export async function POST(request: Request) {
  const flowToken = await getGoogleFlowToken();
  if (!flowToken) {
    return bffProblem(400, "Invalid Google flow", "google_flow_invalid");
  }

  try {
    const client = await createAppServerApiClient({ authenticated: false });
    const body = (await request.json()) as {
      countryId?: unknown;
      firstName?: unknown;
      lastName?: unknown;
    };
    const session = await signUpWithGoogle(client, {
      countryId: typeof body.countryId === "string" ? body.countryId : "",
      firstName: typeof body.firstName === "string" ? body.firstName : "",
      flowToken,
      lastName: typeof body.lastName === "string" ? body.lastName : "",
    });
    const response = NextResponse.json(safeGoogleSessionResponse(session));
    setSessionCookies(response, session);
    clearGoogleFlowCookie(response);
    return response;
  } catch (error) {
    const response = apiRouteError(error);
    if (isApiError(error) && isTerminalGoogleFlowCode(error.code)) {
      clearGoogleFlowCookie(response);
    }
    return response;
  }
}

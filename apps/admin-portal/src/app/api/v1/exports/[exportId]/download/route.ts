import { isUuid, TENANT_ID_HEADER } from "@template/api-client";
import { createForwardedRequestHeaders } from "@template/api-client/server";
import { cookies, headers } from "next/headers";
import { serverEnv } from "@/config/server-env";
import {
  apiRouteError,
  bffProblem,
  notFoundProblem,
} from "@/lib/api-route-error";
import { ACCESS_TOKEN_COOKIE } from "@/lib/session-cookies";

const noStore = { "Cache-Control": "no-store, private" };

export async function GET(
  request: Request,
  { params }: { params: Promise<{ exportId: string }> },
) {
  const { exportId } = await params;
  if (!isUuid(exportId)) return notFoundProblem();
  const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) {
    const response = bffProblem(
      401,
      "Authentication required",
      "authentication_required",
    );
    response.headers.set("Cache-Control", noStore["Cache-Control"]);
    return response;
  }
  try {
    const forwarded = createForwardedRequestHeaders(await headers());
    const response = await fetch(
      new URL(`/api/v1/exports/${exportId}/download`, serverEnv.API_BASE_URL),
      {
        cache: "no-store",
        headers: {
          ...forwarded,
          authorization: `Bearer ${token}`,
          [TENANT_ID_HEADER]: serverEnv.TENANT_ID,
        },
        redirect: "manual",
      },
    );
    if (response.status >= 400) {
      const retryAfter = response.headers.get("retry-after");
      if (
        response.headers
          .get("content-type")
          ?.includes("application/problem+json")
      ) {
        return new Response(response.body, {
          headers: {
            ...noStore,
            "Content-Type": "application/problem+json",
            ...(retryAfter ? { "Retry-After": retryAfter } : {}),
          },
          status: response.status,
        });
      }
      const problem = bffProblem(
        response.status,
        "Export download unavailable",
      );
      problem.headers.set("Cache-Control", noStore["Cache-Control"]);
      if (retryAfter) problem.headers.set("Retry-After", retryAfter);
      return problem;
    }
    const location = response.headers.get("location");
    const destination = location ? URL.parse(location) : null;
    if (
      response.status >= 300 &&
      response.status < 400 &&
      destination?.protocol === "https:" &&
      !destination.username &&
      !destination.password
    ) {
      if (request.headers.get("accept") === "application/json") {
        return Response.json({ location }, { headers: noStore });
      }
      return new Response(null, {
        headers: { ...noStore, Location: destination.href },
        status: 302,
      });
    }
    await response.body?.cancel();
    const problem = bffProblem(
      502,
      "Export download unavailable",
      "invalid_response",
    );
    problem.headers.set("Cache-Control", noStore["Cache-Control"]);
    return problem;
  } catch (error) {
    const response = apiRouteError(error);
    response.headers.set("Cache-Control", noStore["Cache-Control"]);
    return response;
  }
}

import { TENANT_ID_HEADER } from "@template/api-client";
import { createForwardedRequestHeaders } from "@template/api-client/server";
import { cookies, headers } from "next/headers";
import { serverEnv } from "@/config/server-env";
import { isGuid } from "@/lib/admin-step-up";
import { notFoundProblem } from "@/lib/api-route-error";
import { ACCESS_TOKEN_COOKIE } from "@/lib/session-cookies";

const noStore = { "Cache-Control": "no-store, private" };

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ exportId: string }> },
) {
  const { exportId } = await params;
  if (!isGuid(exportId)) return notFoundProblem();
  const token = (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) {
    return Response.json(
      { code: "unauthorized", status: 401, title: "Authentication required" },
      { headers: noStore, status: 401 },
    );
  }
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
  const location = response.headers.get("location");
  if (response.status >= 300 && response.status < 400 && location) {
    return new Response(null, {
      headers: { ...noStore, Location: location },
      status: 302,
    });
  }
  return new Response(await response.arrayBuffer(), {
    headers: {
      ...noStore,
      "Content-Type":
        response.headers.get("content-type") ?? "application/problem+json",
    },
    status: response.status,
  });
}

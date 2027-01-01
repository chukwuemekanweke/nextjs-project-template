import "server-only";
import { normalizeHttpError } from "../transport/normalize-api-error";
import type { FinancialDocumentExportAcceptedResponse } from "../exports/contracts";
import type { ApiClient } from "../api-client";
import { createApiProblem, problemFromError, type ApiProblem } from "../client";
import { isUuid } from "../client/uuid";
import { TENANT_ID_HEADER } from "../index";
import { createForwardedRequestHeaders } from "./forwarded-headers";

const noStore = { "Cache-Control": "no-store, private" };
function problem({ body, status, headers }: ApiProblem) {
  return Response.json(body, { status, headers: { ...headers, ...noStore } });
}
function bffProblem(status: number, title: string, code?: string) {
  return problem(createApiProblem(status, title, { code }));
}
const missing = () => bffProblem(404, "Not found", "not_found");
const unauthorized = () =>
  bffProblem(401, "Authentication required", "authentication_required");

export async function handlePdfRequest(
  request: Request,
  id: string,
  getToken: () => Promise<string | undefined>,
  submit: (
    key: string,
  ) => Promise<FinancialDocumentExportAcceptedResponse | null>,
) {
  if (!isUuid(id)) return missing();
  const origin = request.headers.get("origin");
  if (
    (origin && origin !== new URL(request.url).origin) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return bffProblem(403, "Forbidden");
  const key = request.headers.get("Idempotency-Key");
  if (!isUuid(key))
    return bffProblem(
      400,
      "A UUID Idempotency-Key is required.",
      "financial_document_export_idempotency_key_invalid",
    );
  try {
    if (!(await getToken())) return unauthorized();
    const accepted = await submit(key);
    return accepted
      ? Response.json(accepted, { status: 202, headers: noStore })
      : missing();
  } catch (error) {
    return problem(problemFromError(error));
  }
}

type Context = { params: Promise<{ exportId: string }> };
export function createExportRoutes({
  getToken,
  getClient,
  allows,
  baseUrl,
  tenantId,
}: {
  getToken: () => Promise<string | undefined>;
  getClient: () => Promise<ApiClient>;
  allows: (type: string) => boolean;
  baseUrl: string;
  tenantId: string;
}) {
  async function handle(
    request: Request,
    { params }: Context,
    download: boolean,
  ) {
    const { exportId } = await params;
    if (!isUuid(exportId)) return missing();
    try {
      const token = await getToken();
      if (!token) return unauthorized();
      // A direct download must pass the same portal type gate as a status read.
      const report = await (
        await getClient()
      ).exports.get({ exportId }, { signal: request.signal });
      if (!allows(report.exportType)) return missing();
      if (!download) return Response.json(report, { headers: noStore });
      if (report.status === "Expired") return bffProblem(410, "Export expired");
      if (report.status !== "Completed")
        return bffProblem(409, "Export unavailable");
      return await downloadExport(request, exportId, token, baseUrl, tenantId);
    } catch (error) {
      return problem(problemFromError(error));
    }
  }
  return {
    status: (request: Request, context: Context) =>
      handle(request, context, false),
    download: (request: Request, context: Context) =>
      handle(request, context, true),
  };
}

async function downloadExport(
  request: Request,
  exportId: string,
  token: string,
  baseUrl: string,
  tenantId: string,
) {
  const response = await fetch(
    new URL(`/api/v1/exports/${exportId}/download`, baseUrl),
    {
      cache: "no-store",
      headers: {
        ...createForwardedRequestHeaders(request.headers),
        authorization: `Bearer ${token}`,
        [TENANT_ID_HEADER]: tenantId,
      },
      redirect: "manual",
      signal: request.signal,
    },
  );
  if (response.status >= 400) {
    const payload = response.headers
      .get("content-type")
      ?.includes("application/problem+json")
      ? await response.json().catch(() => undefined)
      : undefined;
    if (!response.bodyUsed) await response.body?.cancel();
    throw normalizeHttpError(response, payload, {
      method: "GET",
      path: "/api/v1/exports/{exportId}/download",
    });
  }
  await response.body?.cancel();
  const location = response.headers.get("location");
  const destination =
    location && /^https:\/\/[^/\s\\]+(?:\/[^\s\\]*)?$/i.test(location)
      ? URL.parse(location)
      : null;
  if (
    response.status === 302 &&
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
  return bffProblem(502, "Export download unavailable", "invalid_response");
}

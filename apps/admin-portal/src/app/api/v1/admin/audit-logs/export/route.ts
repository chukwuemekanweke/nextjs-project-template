import {
  validateAdminAuditLogsQuery,
  type ExportAdminAuditLogsRequest,
} from "@template/api-client/admin-audit-logs";
import { apiRouteError, invalidRequestProblem } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";

const EXPORT_FIELDS = [
  "search",
  "action",
  "actorUserId",
  "targetType",
  "targetId",
  "tenantId",
  "correlationId",
  "fromUtc",
  "toUtc",
] as const;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const noStore = (response: Response) => {
  response.headers.set("Cache-Control", "no-store, private");
  return response;
};

export async function POST(request: Request) {
  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim() ?? "";
  if (!UUID.test(idempotencyKey)) {
    return noStore(
      invalidRequestProblem("A non-empty UUID Idempotency-Key is required."),
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStore(invalidRequestProblem("Invalid audit export filters."));
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return noStore(invalidRequestProblem("Invalid audit export filters."));
  }
  const source = body as Record<string, unknown>;
  const value: ExportAdminAuditLogsRequest = {};
  for (const field of EXPORT_FIELDS) {
    const raw = source[field];
    if (raw === undefined || raw === null || raw === "") continue;
    if (typeof raw !== "string") {
      return noStore(invalidRequestProblem("Invalid audit export filters."));
    }
    value[field] = raw.trim();
  }
  const errors = validateAdminAuditLogsQuery(value);
  if (Object.keys(errors).length > 0) {
    return noStore(
      invalidRequestProblem(
        "Invalid audit export filters.",
        Object.fromEntries(
          Object.entries(errors).map(([key, message]) => [key, [message]]),
        ),
      ),
    );
  }
  try {
    const accepted = await (
      await createAppServerApiClient()
    ).adminAuditLogs.requestExport(value, idempotencyKey);
    return Response.json(accepted, {
      headers: { "Cache-Control": "no-store, private" },
      status: 202,
    });
  } catch (error) {
    return noStore(apiRouteError(error));
  }
}

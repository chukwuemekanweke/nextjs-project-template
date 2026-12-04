import { apiRouteError } from "@/lib/api-route-error";
import { invalidRequestResponse, isGuid } from "@/lib/admin-step-up";
import {
  parseAdminUserAction,
  withAdminUserStepUp,
} from "@/lib/admin-user-step-up";
import { createAppServerApiClient } from "@/lib/server-api";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string; userId: string }> },
) {
  try {
    const { action, userId } = await params;
    if (action !== "lock" && action !== "unlock")
      return new Response(null, { status: 404 });
    if (!isGuid(userId)) return invalidRequestResponse();
    const input = await parseAdminUserAction(request);
    if (!input) return invalidRequestResponse();
    const path = `/api/v1/admin/users/${userId}/${action}`;
    const client = await createAppServerApiClient();
    const result = await withAdminUserStepUp({
      ...input,
      intendedRequest: {
        body: { reason: input.reason },
        method: "POST",
        path,
        query: null,
      },
      operation: action === "lock" ? "admin.users.lock" : "admin.users.unlock",
      perform: (body, headers) =>
        action === "lock"
          ? client.adminUsers.lock({ userId }, body, { headers })
          : client.adminUsers.unlock({ userId }, body, { headers }),
    });
    return Response.json(result);
  } catch (error) {
    return apiRouteError(error);
  }
}

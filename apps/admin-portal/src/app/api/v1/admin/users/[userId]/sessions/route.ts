import { apiRouteError } from "@/lib/api-route-error";
import { invalidRequestResponse, isGuid } from "@/lib/admin-step-up";
import {
  parseAdminUserAction,
  withAdminUserStepUp,
} from "@/lib/admin-user-step-up";
import { createAppServerApiClient } from "@/lib/server-api";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const { userId } = await params;
    if (!isGuid(userId)) return invalidRequestResponse();
    const input = await parseAdminUserAction(request);
    if (!input) return invalidRequestResponse();
    const path = `/api/v1/admin/users/${userId}/sessions`;
    const client = await createAppServerApiClient();
    const result = await withAdminUserStepUp({
      ...input,
      intendedRequest: {
        body: { reason: input.reason },
        method: "DELETE",
        path,
        query: null,
      },
      operation: "admin.users.sessions.revoke-all",
      perform: (body, headers) =>
        client.adminUsers.revokeAllSessions({ userId }, body, { headers }),
    });
    return Response.json(result);
  } catch (error) {
    return apiRouteError(error);
  }
}

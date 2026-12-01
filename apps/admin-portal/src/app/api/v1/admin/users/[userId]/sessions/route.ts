import { apiRouteError } from "@/lib/api-route-error";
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
    const input = await parseAdminUserAction(request);
    if (!input)
      return Response.json({ title: "Invalid request" }, { status: 400 });
    const { userId } = await params;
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

import { apiRouteError } from "@/lib/api-route-error";
import { invalidRequestResponse, isGuid } from "@/lib/admin-step-up";
import {
  parseAdminUserAction,
  withAdminUserStepUp,
} from "@/lib/admin-user-step-up";
import { createAppServerApiClient } from "@/lib/server-api";

async function mutate(
  request: Request,
  params: Promise<{ roleName: string; userId: string }>,
  assign: boolean,
) {
  try {
    const { roleName, userId } = await params;
    if (!isGuid(userId) || !roleName.trim() || roleName.length > 256)
      return invalidRequestResponse();
    const input = await parseAdminUserAction(request);
    if (!input) return invalidRequestResponse();
    const method = assign ? "PUT" : "DELETE";
    const path = `/api/v1/admin/users/${userId}/roles/${encodeURIComponent(roleName)}`;
    const client = await createAppServerApiClient();
    const result = await withAdminUserStepUp({
      ...input,
      intendedRequest: {
        body: { reason: input.reason },
        method,
        path,
        query: null,
      },
      operation: assign
        ? "admin.users.roles.assign"
        : "admin.users.roles.remove",
      perform: (body, headers) =>
        assign
          ? client.adminUsers.assignRole({ roleName, userId }, body, {
              headers,
            })
          : client.adminUsers.removeRole({ roleName, userId }, body, {
              headers,
            }),
    });
    return Response.json(result);
  } catch (error) {
    return apiRouteError(error);
  }
}

export const PUT = (
  request: Request,
  context: { params: Promise<{ roleName: string; userId: string }> },
) => mutate(request, context.params, true);
export const DELETE = (
  request: Request,
  context: { params: Promise<{ roleName: string; userId: string }> },
) => mutate(request, context.params, false);

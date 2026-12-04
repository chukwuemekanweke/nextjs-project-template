import { adminSubscriptionStepUpOperations as stepUp } from "@template/api-client/admin-subscriptions";
import {
  invalidRequestResponse,
  invalidStepUpResponse,
  isGuid,
  readAdminStepUpCode,
  readJsonObject,
  withAdminStepUp,
} from "@/lib/admin-step-up";
import { apiRouteError } from "@/lib/api-route-error";
import { createAppServerApiClient } from "@/lib/server-api";
import { parseSubscriptionActionBody } from "../../subscription-request";

/*
 * Subscription lifecycle actions (subscriptions.manage). Each needs a fresh
 * authenticator code, exchanged here for a single-use proof bound to the
 * action's operation, path and exact body. The action is performed once;
 * a failure is returned, never retried with the same proof. Purchase
 * fulfillment retries answer 202 Accepted: requested, not completed.
 */

const ACTIONS = {
  "cancellation-at-period-end": {
    operation: stepUp.cancelAtPeriodEnd,
    reasonRequired: true,
    status: 200,
  },
  "immediate-cancellation": {
    operation: stepUp.cancelImmediately,
    reasonRequired: true,
    status: 200,
  },
  "purchase-fulfillment-retries": {
    operation: stepUp.retryPurchaseFulfillment,
    reasonRequired: false,
    status: 202,
  },
} as const;

type ActionName = keyof typeof ACTIONS;
const isAction = (value: string): value is ActionName =>
  Object.hasOwn(ACTIONS, value);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string; subscriptionId: string }> },
) {
  const { action, subscriptionId } = await params;
  if (!isGuid(subscriptionId) || !isAction(action)) {
    return new Response(null, { status: 404 });
  }
  const config = ACTIONS[action];
  const code = readAdminStepUpCode(request);
  if (!code) return invalidStepUpResponse();
  const json = await readJsonObject(request);
  const parsed = json
    ? parseSubscriptionActionBody(json, config.reasonRequired)
    : null;
  if (!parsed?.ok) return invalidRequestResponse(parsed?.title);
  const body = parsed.value;
  try {
    const client = await createAppServerApiClient();
    const result = await withAdminStepUp<unknown>({
      code,
      intendedRequest: {
        body,
        method: "POST",
        path: `/api/v1/admin/subscriptions/${subscriptionId}/${action}`,
        query: null,
      },
      operation: config.operation,
      perform: (headers) => {
        const path = { subscriptionId };
        switch (action) {
          case "immediate-cancellation":
            return client.adminSubscriptions.cancelImmediately(
              path,
              { reason: body.reason ?? "", tenantId: body.tenantId },
              { headers },
            );
          case "cancellation-at-period-end":
            return client.adminSubscriptions.cancelAtPeriodEnd(
              path,
              { reason: body.reason ?? "", tenantId: body.tenantId },
              { headers },
            );
          case "purchase-fulfillment-retries":
            return client.adminSubscriptions.retryPurchaseFulfillment(
              path,
              body,
              { headers },
            );
        }
      },
    });
    return Response.json(result, { status: config.status });
  } catch (error) {
    return apiRouteError(error);
  }
}

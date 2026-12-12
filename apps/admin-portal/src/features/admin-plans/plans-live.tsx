"use client";

import { isApiError } from "@template/api-client";
import type { AdminSubscriptionPlanResponse } from "@template/api-client/admin-subscription-plans";
import {
  useAdminSubscriptionPlans,
  useCreateAdminSubscriptionPlan,
  useSetAdminSubscriptionPlanActivation,
  useUpdateAdminSubscriptionPlan,
} from "@template/api-react/admin-subscription-plans";
import { useCurrencies } from "@template/api-react/reference-data";
import { Alert } from "@template/ui-core";
import { useMemo, useState } from "react";
import type {
  AdminListState,
  AdminOptionsState,
} from "../admin-billing-shared/billing-model";
import type { AdminPlan } from "./plans-model";
import {
  PlansScreen,
  type SavePlanHandler,
  type SetPlanActivationHandler,
} from "./plans-screen";
import {
  readErrorMessage,
  forbiddenRequestDetails,
} from "@/components/admin-patterns";

/**
 * Live plan management (CAF-FE-014) on `api/v1/admin/subscription-plans`.
 * Reads need `subscriptions.read`; writes need `subscriptions.plans.manage`
 * and a fresh authenticator code per write. The list is refreshed after a
 * confirmed write; nothing is shown as saved before the backend confirms.
 */
export const PLANS_READ_PERMISSION = "subscriptions.read";

/**
 * There is no admin currency directory endpoint, so a new plan can use a
 * currency an existing plan already uses (DR: plan currency source).
 */
export const NO_PLAN_CURRENCY_REASON =
  "New plans use a currency an existing plan already uses, and there are no plans yet. A currency directory is not available.";

export function mapAdminPlan(plan: AdminSubscriptionPlanResponse): AdminPlan {
  return {
    code: plan.code,
    currencyCode: plan.currencyCode,
    currencyId: plan.currencyId,
    description: plan.description ?? null,
    features: plan.features ?? [],
    id: plan.id,
    isActive: plan.isActive,
    name: plan.name,
    prices: plan.prices,
    // The admin plans API reports no subscriber counts.
    subscriberCount: null,
  };
}

/** Distinct currencies of the existing plans, by id. */
export function planCurrencyOptions(
  plans: readonly AdminPlan[],
): AdminOptionsState {
  const byId = new Map<string, string>();
  for (const plan of plans) byId.set(plan.currencyId, plan.currencyCode);
  if (byId.size === 0) {
    return { reason: NO_PLAN_CURRENCY_REASON, state: "unavailable" };
  }
  return {
    options: [...byId]
      .map(([value, label]) => ({ label, value }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    state: "ready",
  };
}

export function planListState(
  query: Readonly<{
    data?: readonly AdminSubscriptionPlanResponse[];
    error: unknown;
    isPending: boolean;
  }>,
): AdminListState<AdminPlan> {
  if (query.isPending) return { state: "loading" };
  if (!query.data) {
    return isApiError(query.error) && query.error.kind === "forbidden"
      ? {
          permission: PLANS_READ_PERMISSION,
          requestDetails: forbiddenRequestDetails(query.error),
          state: "forbidden",
        }
      : {
          message: readErrorMessage(query.error, "Plans could not be loaded."),
          state: "error",
        };
  }
  const rows = query.data.map(mapAdminPlan);
  return {
    page: 1,
    pageSize: Math.max(rows.length, 1),
    rows,
    state: "ready",
    totalItems: rows.length,
    totalPages: 1,
  };
}

export function PlansLive() {
  const plans = useAdminSubscriptionPlans();
  const create = useCreateAdminSubscriptionPlan();
  const update = useUpdateAdminSubscriptionPlan();
  const activation = useSetAdminSubscriptionPlanActivation();
  const [notice, setNotice] = useState<string | null>(null);

  // Authoritative price precision; unavailable, the backend still validates.
  const currencyDirectory = useCurrencies();
  const currencyDecimalPlaces = useMemo(
    () =>
      currencyDirectory.data
        ? new Map(
            currencyDirectory.data.map((currency) => [
              currency.currencyId,
              currency.decimalPlaces,
            ]),
          )
        : undefined,
    [currencyDirectory.data],
  );
  const state = planListState(plans);
  const currencyOptions = useMemo(
    () =>
      state.state === "ready"
        ? planCurrencyOptions(state.rows)
        : plans.isPending
          ? ({ state: "loading" } as const)
          : ({
              message: "Currencies could not be loaded.",
              state: "error",
            } as const),
    [plans.isPending, state],
  );

  const savePlan: SavePlanHandler = async (intent, stepUp) => {
    setNotice(null);
    const reason = stepUp.reason;
    const saved =
      intent.type === "create"
        ? await create.mutateAsync({
            request: { ...intent.request, reason },
            stepUpCode: stepUp.code,
          })
        : await update.mutateAsync({
            planId: intent.planId,
            request: { ...intent.request, reason },
            stepUpCode: stepUp.code,
          });
    setNotice(
      intent.type === "create"
        ? `Plan created: ${saved.name}.`
        : `Plan saved: ${saved.name}.`,
    );
  };

  const setActivation: SetPlanActivationHandler = async (intent, stepUp) => {
    setNotice(null);
    const saved = await activation.mutateAsync({
      planId: intent.plan.id,
      request: { isActive: intent.isActive, reason: stepUp.reason },
      stepUpCode: stepUp.code,
    });
    setNotice(
      saved.isActive
        ? `${saved.name} is active and can be bought and allocated.`
        : `${saved.name} is inactive. Existing subscriptions are unchanged.`,
    );
  };

  return (
    <PlansScreen
      createUnavailableReason={
        currencyOptions.state === "unavailable"
          ? currencyOptions.reason
          : undefined
      }
      currencyDecimalPlaces={currencyDecimalPlaces}
      currencyOptions={currencyOptions}
      notice={
        notice ? (
          <Alert onDismiss={() => setNotice(null)} variant="success">
            {notice}
          </Alert>
        ) : null
      }
      onRetry={() => void plans.refetch()}
      onSavePlan={savePlan}
      onSetActivation={setActivation}
      state={state}
    />
  );
}

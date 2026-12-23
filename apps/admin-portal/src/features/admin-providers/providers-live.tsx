"use client";

import { isApiError } from "@template/api-client";
import type { AdminPaymentProviderResponse } from "@template/api-client/admin-payments";
import {
  useAdminPaymentProviders,
  useSetAdminPaymentProviderActivation,
} from "@template/api-react/admin-payments";
import { Alert } from "@template/ui-core";
import { useMemo, useState } from "react";
import {
  AdminStepUpDialog,
  describeAdminActionFailure,
  forbiddenRequestDetails,
  readErrorMessage,
  type StepUpSubmission,
} from "@/components/admin-patterns";
import type {
  AdminProvider,
  ProviderAction,
  ProviderFilters,
  ProvidersModel,
} from "./providers-model";
import { ProvidersScreen } from "./providers-screen";

const unavailable = (reason: string) =>
  ({ reason, state: "unavailable" }) as const;

export function mapPaymentProvider(
  provider: AdminPaymentProviderResponse,
  pending = false,
): AdminProvider {
  return {
    actions: {
      configure: unavailable("Provider configuration has no backend endpoint."),
      deactivate: provider.isActive
        ? { pending, state: "available" }
        : unavailable("This provider is already inactive."),
      makeActive: provider.isActive
        ? unavailable("This provider is already active.")
        : { pending, state: "available" },
      test: unavailable("Provider connection testing has no backend endpoint."),
    },
    capabilities: [],
    category: "payment",
    description: provider.providerKey,
    id: provider.id,
    name: provider.providerName,
    status: provider.isActive ? "operational" : "inactive",
  };
}

export function providerListState(
  query: Readonly<{
    data?: readonly AdminPaymentProviderResponse[];
    error: unknown;
    isPending: boolean;
  }>,
  filters: ProviderFilters,
  pendingProviderId?: string,
): ProvidersModel {
  if (query.isPending) return { state: "loading" };
  if (!query.data) {
    return isApiError(query.error) && query.error.kind === "forbidden"
      ? {
          permission: "payments.read",
          requestDetails: forbiddenRequestDetails(query.error),
          state: "forbidden",
        }
      : {
          message: readErrorMessage(
            query.error,
            "Payment providers could not be loaded.",
          ),
          state: "error",
        };
  }
  const term = filters.query.trim().toLocaleLowerCase();
  const rows = query.data
    .filter(
      (provider) =>
        !term ||
        provider.providerName.toLocaleLowerCase().includes(term) ||
        provider.providerKey.toLocaleLowerCase().includes(term),
    )
    .map((provider) =>
      mapPaymentProvider(provider, provider.id === pendingProviderId),
    );
  return {
    page: 1,
    pageSize: Math.max(rows.length, 1),
    rows,
    state: "ready",
    totalItems: rows.length,
    totalPages: 1,
  };
}

export function ProvidersLive() {
  const providers = useAdminPaymentProviders();
  const activation = useSetAdminPaymentProviderActivation();
  const [filters, setFilters] = useState<ProviderFilters>({ query: "" });
  const [intent, setIntent] = useState<ProviderAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const model = useMemo(
    () =>
      providerListState(
        providers,
        filters,
        activation.isPending ? activation.variables?.providerId : undefined,
      ),
    [
      activation.isPending,
      activation.variables?.providerId,
      filters,
      providers,
    ],
  );
  const selected =
    intent && model.state === "ready"
      ? model.rows.find((row) => row.id === intent.providerId)
      : undefined;

  async function submit(stepUp: StepUpSubmission) {
    if (!intent || !selected) return;
    setError(null);
    try {
      const isActive = intent.type === "makeActive";
      await activation.mutateAsync({
        providerId: intent.providerId,
        request: {
          isActive,
          ...(stepUp.reason ? { reason: stepUp.reason } : {}),
        },
        stepUpCode: stepUp.code,
      });
      setNotice(`${selected.name} is now ${isActive ? "active" : "inactive"}.`);
      setIntent(null);
    } catch (cause) {
      setError(describeAdminActionFailure(cause).message);
    }
  }

  return (
    <>
      <ProvidersScreen
        filters={filters}
        model={model}
        notice={
          notice ? (
            <Alert onDismiss={() => setNotice(null)} variant="success">
              {notice}
            </Alert>
          ) : null
        }
        onAction={(action) => {
          if (action.type === "makeActive" || action.type === "deactivate") {
            setError(null);
            setIntent(action);
          }
        }}
        onFiltersChange={setFilters}
        onRetry={() => void providers.refetch()}
      />
      {intent && selected ? (
        <AdminStepUpDialog
          action={{
            description: `This changes whether ${selected.name} can be used for new payments.`,
            title: `${intent.type === "makeActive" ? "Activate" : "Deactivate"} ${selected.name}`,
          }}
          confirmLabel={
            intent.type === "makeActive" ? "Activate" : "Deactivate"
          }
          confirmTone={intent.type === "makeActive" ? "primary" : "danger"}
          description="Changing a payment provider requires a fresh authenticator code."
          error={error}
          onCancel={() => {
            if (!activation.isPending) setIntent(null);
          }}
          onSubmit={(stepUp) => void submit(stepUp)}
          open
          pending={activation.isPending}
          reason={{
            hint: "Recorded in administrative audit history. Do not include personal or financial data.",
            label: "Reason (optional)",
            maxLength: 1000,
            required: false,
          }}
        />
      ) : null}
    </>
  );
}

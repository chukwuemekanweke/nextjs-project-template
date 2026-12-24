"use client";

import { isApiError } from "@template/api-client";
import type { AdminPaymentProviderResponse } from "@template/api-client/admin-payments";
import {
  useAdminPaymentProviders,
  useSetAdminPaymentProviderActivation,
} from "@template/api-react/admin-payments";
import { useCurrentPermissions } from "@template/api-react/authentication";
import { Alert, Button } from "@template/ui-core";
import { useEffect, useMemo, useRef, useState } from "react";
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

const unavailable = (reason: string, visibleWhenUnavailable = false) =>
  ({ reason, state: "unavailable", visibleWhenUnavailable }) as const;

export function mapPaymentProvider(
  provider: AdminPaymentProviderResponse,
  pending = false,
  canManage = true,
  managementUnavailableReason?: string,
): AdminProvider {
  const manageUnavailable = unavailable(
    managementUnavailableReason ??
      "The payments.manage permission is required to change providers.",
    Boolean(managementUnavailableReason),
  );
  return {
    actions: {
      configure: unavailable("Provider configuration has no backend endpoint."),
      deactivate: !canManage
        ? manageUnavailable
        : provider.isActive
          ? { pending, state: "available" }
          : unavailable("This provider is already inactive."),
      makeActive: !canManage
        ? manageUnavailable
        : provider.isActive
          ? unavailable("This provider is already active.")
          : { pending, state: "available" },
      test: unavailable("Provider connection testing has no backend endpoint."),
    },
    capabilities: [],
    category: "payment",
    description: provider.providerKey,
    id: provider.id,
    name: provider.providerName,
    status: provider.isActive ? "active" : "inactive",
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
  canManage = true,
  stale = false,
): ProvidersModel {
  if (query.isPending) return { state: "loading" };
  if (isApiError(query.error) && query.error.kind === "forbidden") {
    return {
      permission: "payments.read",
      requestDetails: forbiddenRequestDetails(query.error),
      state: "forbidden",
    };
  }
  if (!query.data) {
    return {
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
      mapPaymentProvider(
        provider,
        provider.id === pendingProviderId,
        canManage && !stale,
        stale
          ? "Refresh the stale provider information before making changes."
          : undefined,
      ),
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
  const permissions = useCurrentPermissions({ enabled: false });
  const canRead =
    permissions.data?.isAdminPortalEligible !== true ||
    permissions.data.permissions.includes("payments.read");
  const canManage =
    permissions.data?.isAdminPortalEligible === true &&
    permissions.data.permissions.includes("payments.manage");
  const stale =
    providers.data !== undefined &&
    providers.isError &&
    !(isApiError(providers.error) && providers.error.kind === "forbidden");
  const submitting = useRef(false);
  const [checkingPermission, setCheckingPermission] = useState(false);
  const [filters, setFilters] = useState<ProviderFilters>({ query: "" });
  const [intent, setIntent] = useState<ProviderAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listModel = useMemo(
    () =>
      providerListState(
        providers,
        filters,
        activation.isPending ? activation.variables?.providerId : undefined,
        canManage,
        stale,
      ),
    [
      activation.isPending,
      activation.variables?.providerId,
      canManage,
      filters,
      providers,
      stale,
    ],
  );
  const model: ProvidersModel = canRead
    ? listModel
    : { permission: "payments.read", state: "forbidden" };
  const selected =
    intent && model.state === "ready"
      ? model.rows.find((row) => row.id === intent.providerId)
      : undefined;
  const selectedProvider = intent
    ? providers.data?.find((provider) => provider.id === intent.providerId)
    : undefined;
  const intentIsApplicable = Boolean(
    intent &&
    selectedProvider &&
    canRead &&
    canManage &&
    !stale &&
    selectedProvider.isActive === (intent.type === "deactivate"),
  );

  useEffect(() => {
    if (intent && !intentIsApplicable && !submitting.current) {
      setIntent(null);
      setError(null);
    }
  }, [intent, intentIsApplicable]);

  async function submit(stepUp: StepUpSubmission) {
    if (!intent || !selected || !canManage || submitting.current) return;
    submitting.current = true;
    setCheckingPermission(true);
    setError(null);
    try {
      const currentPermissions = await permissions.refetch();
      if (
        currentPermissions.isError ||
        !currentPermissions.data?.isAdminPortalEligible ||
        !currentPermissions.data?.permissions.includes("payments.manage")
      ) {
        setError(
          "Your provider-management permission is unavailable. Reconfirm after your permissions have been refreshed.",
        );
        return;
      }
      const currentProviders = await providers.refetch();
      const currentProvider = currentProviders.data?.find(
        (provider) => provider.id === intent.providerId,
      );
      const isActive = intent.type === "makeActive";
      if (currentProviders.isError) {
        setError(
          "Provider information could not be refreshed. Refresh the directory before trying again.",
        );
        return;
      }
      if (!currentProvider || currentProvider.isActive === isActive) {
        setIntent(null);
        setError(null);
        return;
      }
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
    } finally {
      activation.reset();
      submitting.current = false;
      setCheckingPermission(false);
    }
  }

  return (
    <>
      <ProvidersScreen
        filters={filters}
        model={model}
        notice={
          <>
            {notice ? (
              <Alert onDismiss={() => setNotice(null)} variant="success">
                {notice}
              </Alert>
            ) : null}
            {stale ? (
              <Alert
                action={
                  <Button
                    loading={providers.isFetching}
                    onClick={() => void providers.refetch()}
                    size="sm"
                    variant="secondary"
                  >
                    Refresh
                  </Button>
                }
                title="Provider information may be out of date"
                variant="warning"
              >
                Activation states could not be refreshed. Changes are disabled
                until current provider information is available.
              </Alert>
            ) : null}
          </>
        }
        onAction={(action) => {
          if (
            canManage &&
            (action.type === "makeActive" || action.type === "deactivate")
          ) {
            setError(null);
            setIntent(action);
          }
        }}
        onFiltersChange={setFilters}
        onRetry={() => void providers.refetch()}
      />
      {intent && selected && canManage ? (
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
            if (!submitting.current) setIntent(null);
          }}
          onSubmit={(stepUp) => void submit(stepUp)}
          open
          pending={checkingPermission || activation.isPending}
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

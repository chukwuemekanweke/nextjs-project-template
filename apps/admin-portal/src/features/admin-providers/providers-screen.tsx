"use client";

import { useState, type ReactNode } from "react";
import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  CreditCardIcon,
  IconTile,
  ListRow,
  ServerIcon,
  type BadgeTone,
  type TableColumn,
} from "@template/ui-core";
import { AdminPageHeader } from "@/components/integration-status";
import {
  ADMIN_ACTION_UNAVAILABLE,
  AdminForbidden,
  AdminListCard,
  AdminListPager,
  AdminListSearch,
  AdminListTable,
} from "@/components/admin-patterns";
import {
  PROVIDER_ACTION_TYPES,
  canRequestProviderAction,
  type AdminProvider,
  type ProviderAction,
  type ProviderActionType,
  type ProviderFilters,
  type ProviderStatus,
  type ProvidersModel,
} from "./providers-model";

const statusTone: Readonly<Record<ProviderStatus, BadgeTone>> = {
  active: "success",
  degraded: "warning",
  inactive: "neutral",
  operational: "success",
  unknown: "neutral",
};

const statusLabel: Readonly<Record<ProviderStatus, string>> = {
  active: "Active",
  degraded: "Degraded",
  inactive: "Inactive",
  operational: "Operational",
  unknown: "Unknown",
};

const actionLabels: Readonly<Record<ProviderActionType, string>> = {
  configure: "Configure",
  deactivate: "Deactivate",
  makeActive: "Make active",
  test: "Test",
};

/**
 * Provider directory (reference `AdminProvidersPage`). Each operation is
 * enabled only when `onAction` is supplied and the record reports it as
 * available; operations with a confirmation are captured and re-checked
 * against the current record before the intent is reported. Outcomes come
 * back through the model; nothing is assumed to succeed.
 */
export function ProvidersScreen({
  filters,
  model,
  notice,
  onAction,
  onFiltersChange,
  onPageChange,
  onRetry,
}: Readonly<{
  filters: ProviderFilters;
  model: ProvidersModel;
  /** Feedback from the caller (for example a simulated operation). */
  notice?: ReactNode;
  onAction?: (action: ProviderAction) => void;
  onFiltersChange?: (filters: ProviderFilters) => void;
  onPageChange?: (page: number) => void;
  onRetry?: () => void;
}>) {
  const [captured, setCaptured] = useState<ProviderAction | null>(null);

  if (model.state === "forbidden") {
    return (
      <AdminForbidden
        permission={model.permission}
        requestDetails={model.requestDetails}
        resourceLabel="Providers"
      />
    );
  }

  const capturedProvider =
    captured && model.state === "ready"
      ? model.rows.find((row) => row.id === captured.providerId)
      : undefined;
  const confirmation =
    captured && capturedProvider
      ? capturedProvider.actions[captured.type].confirmation
      : undefined;

  function requestAction(action: ProviderAction, provider: AdminProvider) {
    if (provider.actions[action.type].confirmation) {
      setCaptured(action);
      return;
    }
    onAction?.(action);
  }

  function confirmCaptured() {
    if (
      captured &&
      capturedProvider &&
      canRequestProviderAction(capturedProvider, captured.type)
    ) {
      onAction?.(captured);
    }
    setCaptured(null);
  }

  function changeQuery(query: string) {
    onFiltersChange?.({ query });
  }

  const ready =
    model.state === "ready" && !("pagination" in model) ? model : null;
  const groups = ready
    ? PROVIDER_GROUPS.map((group) => ({
        ...group,
        rows: ready.rows.filter((row) => row.category === group.category),
      })).filter((group) => group.rows.length > 0)
    : [];

  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
        description="Switch the external services the platform uses. Sensitive configuration is never displayed."
        title="Providers"
      />
      {notice}
      {onFiltersChange ? (
        <AdminListSearch
          label="Search providers"
          onChange={changeQuery}
          placeholder="Provider name"
          value={filters.query}
        />
      ) : null}
      {ready && groups.length > 0 ? (
        // Reference: payment and service providers as two cards of rows.
        <div className="grid min-w-0 gap-5 md:gap-6 xl:grid-cols-2 xl:items-start">
          {groups.map((group) => (
            <Card className="min-w-0" key={group.category}>
              <CardHeader>
                <div className="min-w-0">
                  <CardTitle>{group.title}</CardTitle>
                  <CardDescription>{group.description}</CardDescription>
                </div>
              </CardHeader>
              <ul aria-label={group.title}>
                {group.rows.map((row) => (
                  <ProviderRow
                    key={row.id}
                    onRequest={onAction ? requestAction : undefined}
                    provider={row}
                  />
                ))}
              </ul>
            </Card>
          ))}
        </div>
      ) : (
        <AdminListCard hideTitle title="Providers">
          <AdminListTable
            caption="Providers"
            columns={providerColumns()}
            emptyTitle="No providers"
            keyField={(row) => row.id}
            loadingLabel="Loading providers"
            onPageChange={onPageChange}
            onRetry={onRetry}
            state={model}
          />
        </AdminListCard>
      )}
      {ready && ready.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AdminListPager
            label="Provider pages"
            onPageChange={onPageChange}
            state={model}
          />
        </div>
      ) : null}
      {captured && confirmation ? (
        <ConfirmDialog
          confirmLabel={confirmation.confirmLabel}
          description={confirmation.description}
          onCancel={() => setCaptured(null)}
          onConfirm={confirmCaptured}
          open
          title={confirmation.title}
        />
      ) : null}
    </section>
  );
}

const PROVIDER_GROUPS = [
  {
    category: "payment",
    description: "Payment providers available for checkout and top-up.",
    title: "Payment providers",
  },
  {
    category: "service",
    description: "One active implementation per service type.",
    title: "Service providers",
  },
] as const;

function ProviderRow({
  onRequest,
  provider,
}: Readonly<{
  onRequest?: (action: ProviderAction, provider: AdminProvider) => void;
  provider: AdminProvider;
}>) {
  // Possible operations are offered; a source may also keep a temporarily
  // unavailable operation visible so its disabled reason is discoverable.
  const offered = PROVIDER_ACTION_TYPES.filter(
    (type) =>
      provider.actions[type].state === "available" ||
      provider.actions[type].visibleWhenUnavailable,
  );
  const details =
    provider.description ??
    (provider.capabilities.length > 0
      ? provider.capabilities.join(" · ")
      : undefined);
  return (
    <ListRow
      actions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Badge tone={statusTone[provider.status]}>
            {statusLabel[provider.status]}
          </Badge>
          {offered.map((type) => (
            <ProviderActionButton
              key={type}
              onRequest={onRequest}
              provider={provider}
              type={type}
            />
          ))}
        </div>
      }
      as="li"
      description={details}
      leading={
        <IconTile>
          {provider.category === "payment" ? (
            <CreditCardIcon />
          ) : (
            <ServerIcon />
          )}
        </IconTile>
      }
      title={provider.name}
    />
  );
}

function providerColumns(): readonly TableColumn<AdminProvider>[] {
  return [
    {
      header: "Provider",
      cell: (row) => (
        <div>
          <p className="text-fg font-semibold">{row.name}</p>
          <p className="text-small text-fg-muted">
            {row.description ??
              (row.category === "payment"
                ? "Payment provider"
                : "Service provider")}
          </p>
        </div>
      ),
    },
    {
      header: "Category",
      cell: (row) => (row.category === "payment" ? "Payment" : "Service"),
    },
    {
      header: "Status",
      cell: (row) => (
        <Badge tone={statusTone[row.status]}>{statusLabel[row.status]}</Badge>
      ),
    },
    {
      header: "Capabilities",
      cell: (row) =>
        row.capabilities.length > 0 ? (
          row.capabilities.join(", ")
        ) : (
          <span className="text-fg-subtle">Not reported</span>
        ),
    },
  ];
}

function ProviderActionButton({
  onRequest,
  provider,
  type,
}: Readonly<{
  onRequest?: (action: ProviderAction, provider: AdminProvider) => void;
  provider: AdminProvider;
  type: ProviderActionType;
}>) {
  const availability = provider.actions[type];
  const pending = availability.state === "available" && availability.pending;
  let reason: string | undefined;
  if (availability.state === "unavailable") {
    reason = availability.reason;
  } else if (!onRequest) {
    reason = ADMIN_ACTION_UNAVAILABLE;
  }
  const enabled =
    Boolean(onRequest) && canRequestProviderAction(provider, type);

  return (
    <Button
      aria-label={`${actionLabels[type]} ${provider.name}`}
      disabled={!enabled}
      loading={pending}
      onClick={() => onRequest?.({ providerId: provider.id, type }, provider)}
      size="sm"
      title={reason}
      variant="secondary"
    >
      {actionLabels[type]}
      {reason ? <span className="sr-only">. {reason}</span> : null}
    </Button>
  );
}

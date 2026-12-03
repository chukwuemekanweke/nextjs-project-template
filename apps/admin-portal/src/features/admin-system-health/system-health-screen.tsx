"use client";

import {
  Badge,
  Button,
  Card,
  CardContent,
  type BadgeTone,
} from "@template/ui-core";
import { AdminPageHeader } from "@/components/integration-status";
import {
  AdminForbidden,
  AdminSectionBody,
  formatAdminDateTime,
  type AdminMetric,
} from "@/components/admin-patterns";
import type {
  HealthStatus,
  ServiceHealth,
  SystemHealthModel,
  SystemHealthRefreshState,
  SystemHealthScreenState,
} from "./system-health-model";

const tone: Readonly<Record<HealthStatus, BadgeTone>> = {
  degraded: "warning",
  operational: "success",
  unavailable: "danger",
  unknown: "neutral",
};

export function SystemHealthScreen({
  state,
  refreshAction,
  onRetry,
  onRefresh,
}: Readonly<{
  onRefresh?: () => void;
  onRetry?: () => void;
  refreshAction: SystemHealthRefreshState;
  state: SystemHealthScreenState;
}>) {
  if (state.state === "forbidden") {
    return (
      <AdminForbidden
        permission={state.permission}
        requestDetails={state.requestDetails}
        resourceLabel="System health"
      />
    );
  }
  const canRefresh = Boolean(onRefresh) && refreshAction.state === "available";
  return (
    <section className="grid gap-5 md:gap-6">
      <AdminPageHeader
        actions={
          <div className="grid justify-items-end gap-1">
            <Button
              disabled={
                !canRefresh ||
                (refreshAction.state === "available" && refreshAction.pending)
              }
              loading={
                refreshAction.state === "available" && refreshAction.pending
              }
              onClick={onRefresh}
              size="sm"
              variant="secondary"
            >
              Refresh
            </Button>
            {!canRefresh ? (
              <span className="text-caption text-fg-subtle">
                {refreshAction.state === "unavailable"
                  ? refreshAction.reason
                  : "Live refresh is unavailable."}
              </span>
            ) : null}
          </div>
        }
        description="Status of services and integrations."
        title="System health"
      />
      <AdminSectionBody label="system health" onRetry={onRetry} section={state}>
        {(model) => <SystemHealthContent model={model} onRetry={onRetry} />}
      </AdminSectionBody>
    </section>
  );
}

function SystemHealthContent({
  model,
  onRetry,
}: Readonly<{ model: SystemHealthModel; onRetry?: () => void }>) {
  return (
    <>
      <p className="text-small text-fg-muted -mt-1 flex items-center gap-2 md:-mt-2">
        Overall status
        <Badge tone={tone[model.overall]}>{statusLabel(model.overall)}</Badge>
      </p>
      <AdminSectionBody
        label="service health"
        onRetry={onRetry}
        section={model.services}
      >
        {(services) =>
          services.length ? (
            // Reference: compact service tiles, four to a row on desktop.
            <ul
              aria-label="Services"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-5 xl:grid-cols-4"
            >
              {services.map((service) => (
                <ServiceTile key={service.id} service={service} />
              ))}
            </ul>
          ) : (
            <Card>
              <CardContent>
                <p className="text-fg-muted">
                  No service checks were reported.
                </p>
              </CardContent>
            </Card>
          )
        }
      </AdminSectionBody>
    </>
  );
}

function metricText(metric: AdminMetric, suffix = ""): string | undefined {
  return metric.state === "ready" ? `${metric.value}${suffix}` : undefined;
}

function ServiceTile({ service }: Readonly<{ service: ServiceHealth }>) {
  const checked = formatAdminDateTime(service.checkedAtUtc);
  const figures = [
    metricText(service.latency),
    metricText(service.uptime, " uptime"),
  ].filter(Boolean);
  return (
    <li className="min-w-0">
      <Card className="h-full">
        <CardContent className="grid gap-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="text-h3 text-fg min-w-0">{service.name}</h3>
            <Badge tone={tone[service.status]}>
              {statusLabel(service.status)}
            </Badge>
          </div>
          {service.description ? (
            <p className="text-small text-fg-muted">{service.description}</p>
          ) : null}
          <p className="text-small text-fg">
            {figures.length > 0
              ? figures.join(" · ")
              : "Latency and uptime not reported"}
          </p>
          <p className="text-caption text-fg-subtle">
            Last checked: {checked ?? "Not reported"}
          </p>
          {service.details?.length ? (
            <ul className="text-small text-fg-muted list-disc pl-5">
              {service.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>
    </li>
  );
}

function statusLabel(status: HealthStatus) {
  if (status === "unknown") {
    return "Unknown";
  }
  return `${status[0]?.toUpperCase()}${status.slice(1)}`;
}

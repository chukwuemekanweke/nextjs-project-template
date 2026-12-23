import {
  Card,
  CardContent,
  ChevronRightIcon,
  CircleAlertIcon,
  IconTile,
  LoadingStatus,
  Skeleton,
  cn,
} from "@template/ui-core";
import type { ReactNode } from "react";
import type { AdminMetric } from "./admin-metric";

/**
 * Admin KPI tile (reference `.stat`): label, formatted value, optional delta
 * and context. Loading announces itself; unavailable and error say so in
 * text and never show a value. `unavailableLabel` replaces the value slot.
 *
 * With `onSelect` (a ready figure only) the label is a button whose hit area
 * covers the tile, marked with a chevron, so the whole card opens the
 * records behind the figure while the heading stays a heading.
 */
export function AdminKpiCard({
  icon,
  label,
  metric,
  onSelect,
  selectLabel,
  unavailableLabel = "Not available",
}: Readonly<{
  icon?: ReactNode;
  label: string;
  metric: AdminMetric;
  /** Opens the records behind the figure (for example a drill-down dialog). */
  onSelect?: () => void;
  /** Accessible purpose of `onSelect`, for example "List active subscriptions". */
  selectLabel?: string;
  unavailableLabel?: string;
}>) {
  const selectable = Boolean(onSelect) && metric.state === "ready";
  return (
    <Card
      aria-busy={metric.state === "loading" || undefined}
      className={
        selectable
          ? "hover:border-brand focus-within:border-brand relative transition-colors"
          : undefined
      }
      data-kpi={label}
      data-selectable={selectable || undefined}
      data-state={metric.state}
    >
      <CardContent className="flex h-full flex-col gap-1">
        {/* Reference `.stat`: label centred on the 40px icon tile. */}
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-small text-fg-muted min-w-0 font-normal break-words">
            {selectable ? (
              <button
                className="text-fg-muted focus-visible:outline-focus cursor-pointer text-left after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2"
                onClick={onSelect}
                type="button"
              >
                {label}
                {selectLabel ? (
                  <span className="sr-only">{` — ${selectLabel}`}</span>
                ) : null}
              </button>
            ) : (
              label
            )}
          </h2>
          {selectable ? (
            <ChevronRightIcon className="text-fg-subtle shrink-0" size="sm" />
          ) : icon ? (
            <IconTile className="max-md:hidden">{icon}</IconTile>
          ) : null}
        </div>
        <KpiBody
          label={label}
          metric={metric}
          unavailableLabel={unavailableLabel}
        />
      </CardContent>
    </Card>
  );
}

function KpiBody({
  label,
  metric,
  unavailableLabel,
}: Readonly<{ label: string; metric: AdminMetric; unavailableLabel: string }>) {
  switch (metric.state) {
    case "loading":
      return (
        <>
          <LoadingStatus label={`Loading ${label.toLowerCase()}`} />
          <Skeleton className="mt-1 h-8 w-24" />
          <Skeleton className="mt-1 h-4 w-32 max-w-full" />
        </>
      );
    case "unavailable":
      return (
        <>
          <p className="text-h2 text-fg-muted">{unavailableLabel}</p>
          <p className="text-small text-fg-subtle">{metric.reason}</p>
        </>
      );
    case "error":
      return (
        <>
          <p className="text-h2 text-fg-muted">Couldn&apos;t load</p>
          <p className="text-small text-danger flex items-start gap-1.5">
            <CircleAlertIcon className="mt-0.5" size="xs" />
            <span>{metric.message}</span>
          </p>
        </>
      );
    case "ready":
      return (
        <>
          {metric.values ? (
            <dl className="mt-1 grid gap-1 md:mt-2">
              {metric.values.map((item) => (
                <div
                  className="flex min-w-0 items-baseline justify-between gap-2"
                  key={item.key}
                >
                  <dt className="text-caption text-fg-muted font-medium">
                    {item.key}
                  </dt>
                  <dd
                    className="text-h3 text-fg min-w-0 text-right break-words"
                    title={item.exactValue}
                  >
                    {item.exactValue ? (
                      <>
                        <span aria-hidden="true">{item.value}</span>
                        <span className="sr-only">{item.exactValue}</span>
                      </>
                    ) : (
                      item.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p
              className="text-stat text-fg mt-1 break-words md:mt-2"
              title={metric.exactValue}
            >
              {metric.exactValue ? (
                <>
                  <span aria-hidden="true">{metric.value}</span>
                  <span className="sr-only">{metric.exactValue}</span>
                </>
              ) : (
                metric.value
              )}
            </p>
          )}
          {metric.delta || metric.context ? (
            <p className="text-small flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {metric.delta ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 font-medium",
                    metric.delta.trend === "up" && "text-success",
                    metric.delta.trend === "down" && "text-danger",
                    metric.delta.trend === "neutral" && "text-fg-muted",
                  )}
                >
                  {metric.delta.label}
                </span>
              ) : null}
              {metric.context ? (
                <span className="text-fg-subtle">{metric.context}</span>
              ) : null}
            </p>
          ) : null}
        </>
      );
  }
}

/**
 * Reference `.grid.g4`: tiles of at least 210px filling the row (four on a
 * desktop content column, three on tablets; a short row stretches), and two
 * columns on phones (`.tp.m .g4`).
 */
export function AdminKpiGrid({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(210px,1fr))] md:gap-5">
      {children}
    </div>
  );
}

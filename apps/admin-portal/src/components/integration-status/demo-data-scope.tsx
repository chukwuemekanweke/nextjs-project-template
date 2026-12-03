"use client";

import { DashboardHeader } from "@template/dashboard-ui";
import { Alert, FlaskIcon, cn } from "@template/ui-core";
import {
  createContext,
  useContext,
  type ComponentProps,
  type ReactNode,
} from "react";
import { IntegrationStatusIndicator } from "./integration-status-indicator";
import {
  SAMPLE_DATA_DISCLOSURE,
  type IntegrationStatus,
} from "./integration-status";

type ScopeValue = Readonly<{
  status: IntegrationStatus;
  disclosure?: string;
}>;

const LIVE: ScopeValue = { status: "live" };
const IntegrationStatusContext = createContext<ScopeValue>(LIVE);

/**
 * Wraps a composition whose data source is (wholly or partly) sample data.
 * Only the composition that imports a `*-demo-data` module renders it, so
 * the page indicator always follows the selected data source; live
 * compositions never render a scope and stay `live`. `disclosure` is the
 * short visible label sensitive pages show under their heading.
 */
export function DemoDataScope({
  children,
  disclosure,
  status = "demo",
}: Readonly<{
  children: ReactNode;
  disclosure?: string;
  status?: Exclude<IntegrationStatus, "live">;
}>) {
  return (
    <IntegrationStatusContext.Provider value={{ disclosure, status }}>
      <div className="contents" data-data-source={status}>
        {children}
      </div>
    </IntegrationStatusContext.Provider>
  );
}

/** The integration status of the nearest scope (`live` outside one). */
export function useIntegrationStatus(): IntegrationStatus {
  return useContext(IntegrationStatusContext).status;
}

/**
 * `DashboardHeader` plus the page's integration indicator beside the title
 * and, on sensitive sample pages, the scope's visible disclosure. Outside a
 * `DemoDataScope` it renders exactly `DashboardHeader`.
 */
export function AdminPageHeader(
  props: Omit<ComponentProps<typeof DashboardHeader>, "titleAdornment">,
) {
  const { disclosure, status } = useContext(IntegrationStatusContext);
  if (status === "live") {
    return <DashboardHeader {...props} />;
  }
  const header = (
    <DashboardHeader
      {...props}
      titleAdornment={<IntegrationStatusIndicator status={status} />}
    />
  );
  return disclosure ? (
    <div className="grid gap-3">
      {header}
      <SampleDataNotice>{disclosure}</SampleDataNotice>
    </div>
  ) : (
    header
  );
}

/**
 * Concise visible sample-data label (page, card, table or section). On a
 * partial page, place one inside every section that shows sample data.
 */
export function SampleDataNotice({
  children = SAMPLE_DATA_DISCLOSURE,
  className,
}: Readonly<{ children?: ReactNode; className?: string }>) {
  return (
    <p
      className={cn(
        "border-warning/40 bg-warning-bg text-warning text-caption inline-flex w-fit max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold",
        className,
      )}
      data-sample-data-notice=""
    >
      <FlaskIcon className="shrink-0" size="xs" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** The scope's indicator alone, for headers that are not `AdminPageHeader`. */
export function ScopedIntegrationIndicator() {
  return <IntegrationStatusIndicator status={useIntegrationStatus()} />;
}

/** The scope's visible disclosure alone, when the scope sets one. */
export function ScopedSampleDisclosure({
  className,
}: Readonly<{ className?: string }>) {
  const { disclosure } = useContext(IntegrationStatusContext);
  return disclosure ? (
    <SampleDataNotice className={className}>{disclosure}</SampleDataNotice>
  ) : null;
}

/**
 * Outcome of a simulated operation on sample data. It always says the
 * change is a demonstration, never that a backend operation succeeded.
 */
export function SimulatedActionNotice({
  children,
  onDismiss,
}: Readonly<{ children: ReactNode; onDismiss?: () => void }>) {
  return (
    <Alert
      data-simulated-action=""
      onDismiss={onDismiss}
      title="Demonstration only"
      variant="info"
    >
      {children}
    </Alert>
  );
}

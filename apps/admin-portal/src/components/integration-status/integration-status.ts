/*
 * API integration status of an admin page: where the data it displays comes
 * from. Page publication and API integration are independent milestones;
 * this status describes the data source the route actually renders, and is
 * set only by the composition that selects that source (see
 * `DemoDataScope`). It is never a fallback switch: a live read that fails
 * shows its own error state, never sample data.
 *
 * - `live`: authoritative backend data; no indicator.
 * - `partial`: live data plus marked sample sections.
 * - `demo`: sample data only, because the API integration is pending.
 */
export const INTEGRATION_STATUSES = ["live", "partial", "demo"] as const;
export type IntegrationStatus = (typeof INTEGRATION_STATUSES)[number];

export type IntegrationStatusCopy = Readonly<{
  /** Accessible name of the indicator. */
  label: string;
  /** Explanation shown on press, tap or keyboard activation. */
  explanation: string;
}>;

export const integrationStatusCopy: Readonly<
  Record<Exclude<IntegrationStatus, "live">, IntegrationStatusCopy>
> = {
  demo: {
    explanation:
      "This page displays sample data because its API integration has not been completed. The figures and records do not represent actual system activity.",
    label: "API integration pending — sample data",
  },
  partial: {
    explanation:
      "Some sections use live data, while marked sections display sample data.",
    label: "API integration partially complete",
  },
};

/** Default visible disclosure for sample data on a page or section. */
export const SAMPLE_DATA_DISCLOSURE = "Sample data — API integration pending";

import { ApiError } from "@template/api-client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * The live composition with mocked hooks: the URL drives one validated
 * query for every report, filter changes go through `router.replace`, and a
 * failed read shows its error state (never sample data). The records
 * dialog stays closed, so no drill-down read runs on load.
 */

const hooks = vi.hoisted(() => ({
  currencies: vi.fn(),
  directory: vi.fn(),
  tenants: vi.fn(),
  plans: vi.fn(),
  renewalRecords: vi.fn(),
  renewals: vi.fn(),
  statuses: vi.fn(),
  subscriptions: vi.fn(),
  summary: vi.fn(),
  timeline: vi.fn(),
}));
const navigation = vi.hoisted(() => ({
  params: new URLSearchParams(),
  replace: vi.fn(),
}));

vi.mock("@template/api-react/admin-subscription-analytics", () => ({
  useSubscriptionAnalyticsPlans: hooks.plans,
  useSubscriptionAnalyticsRenewalRecords: hooks.renewalRecords,
  useSubscriptionAnalyticsRenewals: hooks.renewals,
  useSubscriptionAnalyticsStatuses: hooks.statuses,
  useSubscriptionAnalyticsSubscriptions: hooks.subscriptions,
  useSubscriptionAnalyticsSummary: hooks.summary,
  useSubscriptionAnalyticsTimeline: hooks.timeline,
}));
vi.mock("@template/api-react/admin-subscription-plans", () => ({
  useAdminSubscriptionPlans: hooks.directory,
}));
vi.mock("@template/api-react/admin-tenants", () => ({
  useAdminTenants: hooks.tenants,
}));
vi.mock("@template/api-react/reference-data", () => ({
  useCurrencies: hooks.currencies,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/analytics/subscriptions",
  useRouter: () => ({ push: vi.fn(), replace: navigation.replace }),
  useSearchParams: () => navigation.params,
}));

// The real screen, spied on so a test can read the props it was given.
const screen = vi.hoisted(() => ({ props: vi.fn() }));
vi.mock("./subscription-analytics-screen", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("./subscription-analytics-screen")>();
  return {
    SubscriptionAnalyticsScreen: (
      props: Parameters<typeof actual.SubscriptionAnalyticsScreen>[0],
    ) => {
      screen.props(props);
      return actual.SubscriptionAnalyticsScreen(props);
    },
  };
});

import { SubscriptionAnalyticsLive } from "./subscription-analytics-live";

/** Renders the composition and returns the props its screen received. */
function renderScreenProps<T>(): T {
  renderToStaticMarkup(<SubscriptionAnalyticsLive />);
  return screen.props.mock.calls.at(-1)![0] as T;
}

const planId = "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33";
const currencyId = "8b8f2f8e-3d63-4a0e-9c41-1d0a2f1b9a10";
const tenantId = "1a1a1a1a-2b2b-4c3c-8d4d-5e5e5e5e5e5e";

const settled = (data: unknown) => ({
  data,
  error: null,
  isError: false,
  isPending: false,
  refetch: vi.fn(),
});
const pending = () => ({
  data: undefined,
  error: null,
  isError: false,
  isPending: true,
  refetch: vi.fn(),
});

beforeEach(() => {
  vi.clearAllMocks();
  navigation.params = new URLSearchParams();
  hooks.directory.mockReturnValue(settled([]));
  hooks.currencies.mockReturnValue(settled([]));
  hooks.tenants.mockReturnValue(settled({ pages: [{ items: [] }] }));
  hooks.plans.mockReturnValue(pending());
  hooks.renewals.mockReturnValue(pending());
  hooks.statuses.mockReturnValue(pending());
  hooks.summary.mockReturnValue(pending());
  hooks.timeline.mockReturnValue(pending());
});

describe("SubscriptionAnalyticsLive", () => {
  it("sends the same validated URL filters to every report", () => {
    navigation.params = new URLSearchParams(
      `range=custom&from=2026-01-01&to=2026-03-31&interval=month&plan=${planId}&owner=Tenant&tenant=${tenantId}&currencyId=${currencyId}&tenantId=x&status=Active`,
    );
    renderToStaticMarkup(<SubscriptionAnalyticsLive />);
    const query = {
      currencyId,
      from: "2026-01-01",
      ownerType: "Tenant",
      planId,
      tenantId,
      to: "2026-03-31",
    };
    expect(hooks.summary).toHaveBeenCalledWith(query);
    expect(hooks.renewals).toHaveBeenCalledWith(query);
    expect(hooks.plans).toHaveBeenCalledWith(query);
    expect(hooks.statuses).toHaveBeenCalledWith(query);
    expect(hooks.timeline).toHaveBeenCalledWith({
      ...query,
      interval: "Month",
    });
  });

  it("never forwards invalid URL values", () => {
    navigation.params = new URLSearchParams(
      "range=custom&from=2026-03-01&to=2026-01-01&plan=basic&owner=User&currencyId=NGN&tenant=acme",
    );
    renderToStaticMarkup(<SubscriptionAnalyticsLive />);
    const query = hooks.summary.mock.calls[0]![0] as Record<string, unknown>;
    expect(query.tenantId).toBeUndefined();
    expect(query.planId).toBeUndefined();
    expect(query.ownerType).toBeUndefined();
    expect(query.currencyId).toBeUndefined();
    expect(query.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("changes every report through the URL with router.replace", () => {
    const props = renderScreenProps<{
      filters: Record<string, unknown>;
      onFiltersChange: (filters: unknown) => void;
    }>();
    props.onFiltersChange({
      ...props.filters,
      currency: currencyId,
      interval: "week",
      plan: planId,
      tenant: tenantId,
    });
    expect(navigation.replace).toHaveBeenCalledWith(
      `/analytics/subscriptions?range=30d&interval=week&plan=${planId}&tenant=${tenantId}&currencyId=${currencyId}`,
      { scroll: false },
    );
    navigation.replace.mockClear();
    props.onFiltersChange({
      ...props.filters,
      customRange: { end: "2026-01-01", start: "2026-03-01" },
      range: "custom",
    });
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("shows the error state, not sample data, when the summary fails", () => {
    hooks.summary.mockReturnValue({
      ...settled(undefined),
      error: new ApiError({
        code: "service_unavailable",
        correlationId: "0HN8:7",
        kind: "server",
        safeMessage: "Server error.",
        status: 503,
        title: "Unavailable",
      }),
      isError: true,
    });
    const markup = renderToStaticMarkup(<SubscriptionAnalyticsLive />);
    expect(markup).toContain(
      "Subscription analytics are temporarily unavailable. Try again shortly. Request ID: 0HN8:7.",
    );
    expect(markup).not.toMatch(/MRR over time|Sample|demo/i);
  });

  it("retries only the failed reads", () => {
    const failedSummary = {
      ...settled(undefined),
      error: new Error("boom"),
      isError: true,
    };
    hooks.summary.mockReturnValue(failedSummary);
    renderScreenProps<{ onRetry: () => void }>().onRetry();
    expect(failedSummary.refetch).toHaveBeenCalledTimes(1);
    expect(
      hooks.directory.mock.results[0]!.value.refetch,
    ).not.toHaveBeenCalled();
    expect(
      hooks.currencies.mock.results[0]!.value.refetch,
    ).not.toHaveBeenCalled();
  });

  it("loads at most one page of tenants for the tenant filter", () => {
    hooks.tenants.mockReturnValue(
      settled({ pages: [{ items: [{ id: tenantId, name: "Acme" }] }] }),
    );
    const props = renderScreenProps<{ tenantOptions: unknown }>();
    expect(hooks.tenants).toHaveBeenCalledWith({ limit: 100 });
    expect(props.tenantOptions).toEqual({
      options: [{ label: "Acme", value: tenantId }],
      state: "ready",
    });
  });

  it("keeps the records dialog closed and its reads idle on load", () => {
    hooks.summary.mockReturnValue(
      settled({
        activeSubscriptions: 3,
        cancelAtPeriodEndSubscriptions: 0,
        churnedSubscriptions: 0,
        failedRenewals: 0,
        from: "2026-11-01",
        newSubscriptions: 1,
        pastDueSubscriptions: 0,
        renewalSuccessRate: null,
        revenues: [],
        successfulRenewals: 0,
        to: "2026-11-30",
      }),
    );
    const markup = renderToStaticMarkup(<SubscriptionAnalyticsLive />);
    expect(markup).not.toContain('role="dialog"');
    expect(hooks.subscriptions).not.toHaveBeenCalled();
    expect(hooks.renewalRecords).not.toHaveBeenCalled();
    // The KPI opens the dialog rather than navigating away.
    expect(markup).toContain("List the active subscriptions");
  });
});

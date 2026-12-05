import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type {
  SubscriptionAnalyticsFilters,
  SubscriptionAnalyticsModel,
} from "./subscription-analytics-model";
import { subscriptionAnalyticsPreview } from "./subscription-analytics-preview.fixtures";
import { SubscriptionAnalyticsScreen } from "./subscription-analytics-screen";

const planId = "5f0c7b9e-2b1a-4d0f-8a6e-0c9e4d1b2a33";
const filters: SubscriptionAnalyticsFilters = {
  currency: "",
  customRange: { end: "2026-11-30", start: "2026-11-01" },
  interval: "day",
  owner: "",
  plan: "",
  range: "30d",
  tenant: "",
};

const render = (
  props: Partial<Parameters<typeof SubscriptionAnalyticsScreen>[0]> = {},
) =>
  renderToStaticMarkup(
    <SubscriptionAnalyticsScreen
      filters={filters}
      state={{ data: subscriptionAnalyticsPreview, state: "ready" }}
      {...props}
    />,
  );

describe("SubscriptionAnalyticsScreen", () => {
  it("renders revenue, lifecycle, renewal and plan aggregates", () => {
    const markup = render();
    expect(markup).toContain("Subscription analytics");
    for (const title of [
      "MRR over time",
      "Active subscriptions",
      "New vs churned",
      "Renewals · successful vs failed",
      "Active by plan",
    ]) {
      expect(markup).toContain(title);
    }
    expect(markup).toContain("Amounts are reported in NGN.");
    expect(markup).toContain("MRR (NGN)");
    expect(markup).toContain("ARR (NGN)");
    expect(markup).toContain("94.8%");
    expect(markup).toContain(
      "Pending 4 · Awaiting reconciliation 1 · Failed payment attempts 19",
    );
    expect(markup).toMatch(/href="\/subscriptions"[^>]*>View subscriptions/);
  });

  it("shows currency-separated revenue instead of a combined figure", () => {
    const model: SubscriptionAnalyticsModel = {
      ...subscriptionAnalyticsPreview,
      currencyRevenues: [
        {
          arr: "NGN 120,000.00",
          currencyCode: "NGN",
          currencyId: "n",
          mrr: "NGN 10,000.00",
        },
        { arr: "$12.00", currencyCode: "USD", currencyId: "u", mrr: "$1.00" },
      ],
      reportedCurrencyCode: "",
    };
    const markup = render({ state: { data: model, state: "ready" } });
    expect(markup).toContain("NGN: MRR NGN 10,000.00 · ARR NGN 120,000.00");
    expect(markup).toContain("USD: MRR $1.00 · ARR $12.00");
    expect(markup).toContain("never combined");
    expect(markup).not.toContain("Amounts are reported in");
  });

  it("shows plan percentages as reported and links each plan", () => {
    const model: SubscriptionAnalyticsModel = {
      ...subscriptionAnalyticsPreview,
      planBreakdown: {
        segments: [
          {
            href: `/subscriptions?status=Active&plan=${planId}`,
            hrefLabel: "current active Basic subscriptions",
            label: "Basic",
            series: 1,
            share: "33.33%",
            value: 1,
          },
          { label: "Pro", series: 4, share: "66.67%", value: 2 },
        ],
        state: "ready",
        summary: "Basic 1, Pro 2.",
      },
    };
    const markup = render({ state: { data: model, state: "ready" } });
    expect(markup).toContain("33.33%");
    expect(markup).toContain("66.67%");
    expect(markup).toContain(
      `href="/subscriptions?status=Active&amp;plan=${planId}"`,
    );
  });

  it("offers backend plan and currency ids with an all choice", () => {
    const markup = render({
      currencyOptions: {
        options: [{ label: "NGN", value: "currency-ngn" }],
        state: "ready",
      },
      filters: { ...filters, owner: "Tenant", plan: planId },
      onFiltersChange: () => undefined,
      planOptions: {
        options: [{ label: "Pro", value: planId }],
        state: "ready",
      },
    });
    expect(markup).toContain(">All<");
    expect(markup).toMatch(
      new RegExp(`<option value="${planId}" selected="">Pro`),
    );
    expect(markup).toMatch(/<option value="Tenant" selected="">Tenant/);
    expect(markup).toMatch(/<option value="currency-ngn"[^>]*>NGN/);
    expect(markup).toMatch(/<option value="week"[^>]*>Week/);
  });

  it("explains option read failures on their filters", () => {
    const markup = render({
      onFiltersChange: () => undefined,
      planOptions: { message: "Plans could not be loaded.", state: "error" },
    });
    expect(markup).toContain("Plans could not be loaded.");
  });

  it("renders loading, error and forbidden screen states", () => {
    expect(render({ state: { state: "loading" } })).toContain(
      "Loading subscription analytics",
    );
    const error = render({
      onRetry: () => undefined,
      state: {
        message:
          "Your session has expired. Sign in again to view subscription analytics.",
        state: "error",
      },
    });
    expect(error).toContain("Your session has expired.");
    expect(error).toMatch(/Retry|Try again/);
    expect(error).not.toContain("MRR over time");
    const forbidden = render({
      state: {
        permission: "subscriptions.analytics.read",
        requestDetails: {
          path: "/api/v1/admin/subscriptions/analytics/summary",
          requestId: "r-1",
        },
        state: "forbidden",
      },
    });
    expect(forbidden).toContain("Error 403");
    expect(forbidden).toContain("subscriptions.analytics.read");
    expect(forbidden).toContain("Copy request details");
  });

  it("renders per-chart empty and unavailable states", () => {
    const model: SubscriptionAnalyticsModel = {
      ...subscriptionAnalyticsPreview,
      activeTrend: {
        message: "No subscription activity was reported for this period.",
        state: "empty",
      },
      mrrTrend: {
        reason:
          "Choose a currency to see MRR over time; amounts are never combined across currencies.",
        state: "unavailable",
      },
      planBreakdown: { segments: [], state: "ready", summary: "None." },
    };
    const markup = render({ state: { data: model, state: "ready" } });
    expect(markup).toContain(
      "No subscription activity was reported for this period.",
    );
    expect(markup).toContain("Choose a currency to see MRR over time");
    expect(markup).toContain(
      "No active subscriptions at the end of this period.",
    );
  });
});

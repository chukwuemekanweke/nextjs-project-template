import { ApiError } from "@template/api-client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminDashboardLive } from "./admin-dashboard-live";

const reads = vi.hoisted(() => ({
  active: vi.fn(),
  currencies: vi.fn(),
  kyc: vi.fn(),
  paymentSummary: vi.fn(),
  paymentTimeline: vi.fn(),
  permissions: vi.fn(),
  providers: vi.fn(),
  registrations: vi.fn(),
  subscriptions: vi.fn(),
}));

vi.mock("@template/api-react/admin-active-user-analytics", () => ({
  useActiveUserAnalytics: reads.active,
}));
vi.mock("@template/api-react/admin-kyc", () => ({
  useAdminKycSummary: reads.kyc,
}));
vi.mock("@template/api-react/admin-payment-analytics", () => ({
  usePaymentAnalyticsSummary: reads.paymentSummary,
  usePaymentAnalyticsTimeline: reads.paymentTimeline,
}));
vi.mock("@template/api-react/admin-payments", () => ({
  useAdminPaymentProviders: reads.providers,
}));
vi.mock("@template/api-react/admin-registration-analytics", () => ({
  useRegistrationAnalytics: reads.registrations,
}));
vi.mock("@template/api-react/admin-subscription-analytics", () => ({
  useSubscriptionAnalyticsSummary: reads.subscriptions,
}));
vi.mock("@template/api-react/reference-data", () => ({
  useCurrencies: reads.currencies,
}));
vi.mock("@template/api-react/authentication", () => ({
  useCurrentPermissions: reads.permissions,
}));

const result = (data: unknown, error: unknown = null) => ({
  data,
  error,
  isError: Boolean(error),
  isPending: false,
});
const providerRows = [
  { id: "p", isActive: true, providerName: "Live provider" },
];
const currency = { currencyCode: "JPY", currencyId: "jpy" };

beforeEach(() => {
  reads.permissions.mockReturnValue(
    result({
      isAdminPortalEligible: true,
      permissions: [
        "users.analytics.read",
        "payments.analytics.read",
        "subscriptions.analytics.read",
        "subscriptions.read",
        "kyc.read",
        "payments.read",
      ],
      roles: [],
    }),
  );
  reads.active.mockReturnValue(
    result({ dailyActiveUsers: 0, dailyToMonthlyPercentage: 0 }),
  );
  reads.currencies.mockReturnValue(result(undefined, new Error("Unavailable")));
  reads.kyc.mockReturnValue(
    result({
      inProgressCount: 1,
      pendingCount: 2,
      rejectedLastSevenDaysCount: 0,
    }),
  );
  reads.paymentSummary.mockReturnValue(
    result({
      currencies: [
        { ...currency, successfulVolume: "0" },
        {
          currencyCode: "USD",
          currencyId: "usd",
          successfulVolume: "10.123456",
        },
      ],
      successRate: 20,
    }),
  );
  reads.paymentTimeline.mockReturnValue(result({ buckets: [] }));
  reads.providers.mockReturnValue(result(providerRows));
  reads.registrations.mockReturnValue(
    result({ allTimeCount: 42, registrationCount: 0, timeline: [] }),
  );
  reads.subscriptions.mockReturnValue(
    result({
      activeSubscriptions: 3,
      cancelAtPeriodEndSubscriptions: 0,
      failedRenewals: 0,
      pastDueSubscriptions: 0,
      revenues: [
        { ...currency, mrr: "4.1234" },
        { currencyCode: "USD", currencyId: "usd", mrr: "3.54321" },
      ],
    }),
  );
});

describe("the live dashboard", () => {
  it("renders separate money amounts at unknown precision, zeros and empty charts", () => {
    const markup = renderToStaticMarkup(<AdminDashboardLive />);
    for (const value of [
      "JPY",
      "USD",
      "10.123456",
      "4.1234",
      "3.54321",
      "Live provider",
      "No payments were reported",
      "No registrations were reported",
    ]) {
      expect(markup).toContain(value);
    }
    expect(markup).toContain(">0<");
    expect(markup).not.toContain("Sample data");
  });

  it("removes denied cached data while leaving unrelated panels available", () => {
    reads.providers.mockReturnValue(
      result(
        providerRows,
        new ApiError({
          kind: "forbidden",
          safeMessage: "Forbidden",
          status: 403,
        }),
      ),
    );
    reads.registrations.mockReturnValue({ isPending: true });
    const markup = renderToStaticMarkup(<AdminDashboardLive />);
    expect(markup).not.toContain("Live provider");
    expect(markup).not.toContain('href="/providers"');
    expect(markup).toContain("You do not have permission");
    expect(markup).toContain("10.123456");
    expect(markup).toContain("Loading total users");
  });

  it("hides a confirmed revoked panel and uses an authorized analytics destination", () => {
    reads.permissions.mockReturnValue(
      result({
        isAdminPortalEligible: true,
        permissions: [
          "users.analytics.read",
          "payments.analytics.read",
          "subscriptions.analytics.read",
          "kyc.read",
        ],
        roles: [],
      }),
    );
    const markup = renderToStaticMarkup(<AdminDashboardLive />);
    expect(markup).not.toContain("Live provider");
    expect(markup).not.toContain('href="/providers"');
    expect(markup).toContain('href="/analytics/subscriptions"');
    expect(markup).not.toContain('href="/subscriptions"');
    expect(markup).toContain("10.123456");
  });

  it("keeps the last confirmed access after a failed permission refresh and restores revoked data", () => {
    const snapshot = {
      isAdminPortalEligible: true,
      permissions: [
        "users.analytics.read",
        "payments.analytics.read",
        "subscriptions.analytics.read",
        "subscriptions.read",
        "kyc.read",
        "payments.read",
      ],
      roles: [],
    };
    reads.permissions.mockReturnValue(result(snapshot, new Error("Offline")));
    expect(renderToStaticMarkup(<AdminDashboardLive />)).toContain(
      "Live provider",
    );

    reads.permissions.mockReturnValue(
      result({ ...snapshot, permissions: ["users.analytics.read"] }),
    );
    expect(renderToStaticMarkup(<AdminDashboardLive />)).not.toContain(
      "Live provider",
    );

    reads.permissions.mockReturnValue(result(snapshot));
    expect(renderToStaticMarkup(<AdminDashboardLive />)).toContain(
      "Live provider",
    );
  });
});

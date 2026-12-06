import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { RegistrationAnalyticsFilters } from "./registration-analytics-model";
import { registrationAnalyticsPreview } from "./registration-analytics-preview.fixtures";
import { RegistrationAnalyticsScreen } from "./registration-analytics-screen";

const filters: RegistrationAnalyticsFilters = {
  customRange: { end: "2026-11-25", start: "2026-10-27" },
  granularity: "day",
  query: "",
  range: "30d",
  selectedPeriod: null,
};

describe("RegistrationAnalyticsScreen", () => {
  it("renders typed metrics, the trend and honest user values", () => {
    const markup = renderToStaticMarkup(
      <RegistrationAnalyticsScreen
        filters={filters}
        model={registrationAnalyticsPreview}
      />,
    );
    expect(markup).toContain("Registrations");
    expect(markup).toContain("12,480");
    expect(markup).toContain("Amara Fixture");
    expect(markup).toContain("Never");
    expect(markup).toContain("Not reported");
    expect(markup).toContain("Users registered in the reporting period");
  });

  it("presents the selected chart period as the table's reporting context", () => {
    const markup = renderToStaticMarkup(
      <RegistrationAnalyticsScreen
        filters={{
          ...filters,
          selectedPeriod: { end: "2026-11-24", start: "2026-11-24" },
        }}
        model={registrationAnalyticsPreview}
        onFiltersChange={() => undefined}
      />,
    );
    expect(markup).toMatch(
      /aria-label="24 Nov: [^"]*"[^>]*aria-pressed="true"/,
    );
    expect(markup).toContain("Users registered 24 Nov – 24 Nov 2026 (UTC)");
    expect(markup).toContain("Selected:");
  });

  it("disables filters, search and period selection with a reason", () => {
    const markup = renderToStaticMarkup(
      <RegistrationAnalyticsScreen
        filters={filters}
        model={registrationAnalyticsPreview}
      />,
    );
    expect(markup).toContain("Filtering is not available yet.");
    expect(markup).toMatch(/<input[^>]*disabled=""/);
    // Without a handler the chart has no period buttons to press.
    expect(markup).not.toContain("aria-pressed");
  });

  it("keeps the aggregate sections and restricts only the user list on its 403", () => {
    const markup = renderToStaticMarkup(
      <RegistrationAnalyticsScreen
        filters={filters}
        model={{
          ...registrationAnalyticsPreview,
          users: {
            permission: "users.analytics.read",
            requestDetails: { requestId: "req-7" },
            state: "forbidden",
          },
        }}
      />,
    );
    // Independent sections still render their data.
    expect(markup).toContain("New registrations");
    expect(markup).toContain("12,480");
    // The denied section is a compact in-place state, not a second page.
    expect(markup).toContain('data-state="forbidden"');
    expect(markup).toContain("Restricted");
    expect(markup).toContain("users.analytics.read");
    expect(markup).toContain("req-7");
    expect(markup).not.toContain("Error 403");
    expect(markup).not.toContain("Back to dashboard");
    expect(markup.match(/<h1/g)).toHaveLength(1);
    // No protected rows are shown for the denied section.
    for (const user of registrationAnalyticsPreview.users.state === "ready"
      ? registrationAnalyticsPreview.users.rows
      : []) {
      expect(markup).not.toContain(user.email);
    }
  });

  it("omits user search when the source cannot search", () => {
    const markup = renderToStaticMarkup(
      <RegistrationAnalyticsScreen
        filters={filters}
        model={registrationAnalyticsPreview}
        onFiltersChange={() => undefined}
        supportsSearch={false}
      />,
    );
    expect(markup).not.toContain("Search registered users");
  });
});

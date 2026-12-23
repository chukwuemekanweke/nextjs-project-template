import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminDashboard } from "./admin-dashboard";
import type { AdminDashboardData } from "./admin-dashboard-data";
import { adminDashboardDemoData } from "./admin-dashboard-demo-data";
import { previewAdminDashboard } from "./admin-dashboard-preview.fixtures";

const render = (data: AdminDashboardData) =>
  renderToStaticMarkup(<AdminDashboard data={data} />);

function sectionState(markup: string, attribute: string, name: string) {
  return new RegExp(`data-${attribute}="${name}" data-state="([a-z]+)"`).exec(
    markup,
  )?.[1];
}

describe("admin dashboard route (live data source)", () => {
  it("selects only the live composition", () => {
    const page = readFileSync(
      fileURLToPath(new URL("../page.tsx", import.meta.url)),
      "utf8",
    );
    expect(page).toContain("admin-dashboard-live");
    expect(page).not.toMatch(/admin-dashboard-demo|DemoDataScope/);
  });

  it("keeps every dashboard destination published", () => {
    for (const href of [
      "/analytics/registrations",
      "/kyc",
      "/subscriptions",
      "/providers",
    ]) {
      expect(
        existsSync(
          fileURLToPath(new URL(`..${href}/page.tsx`, import.meta.url)),
        ),
        href,
      ).toBe(true);
    }
  });
});

describe("adminDashboardDemoData", () => {
  it("is deterministic for a period", () => {
    expect(adminDashboardDemoData("30d")).toEqual(
      adminDashboardDemoData("30d"),
    );
  });

  it("re-derives the figures and window for each reporting period", () => {
    const week = adminDashboardDemoData("7d");
    const quarter = adminDashboardDemoData("90d");
    expect(week.period).toEqual({
      preset: "7d",
      range: { end: "2026-11-30", start: "2026-11-24" },
    });
    expect(quarter.period.range).toEqual({
      end: "2026-11-30",
      start: "2026-09-02",
    });
    if (week.registrations.state !== "ready") throw new Error("not ready");
    expect(week.registrations.categories).toHaveLength(7);
    expect(week.kpis.paymentVolume).not.toEqual(quarter.kpis.paymentVolume);
  });

  it("labels chart summaries as sample data", () => {
    const data = adminDashboardDemoData("30d");
    for (const chart of [data.registrations, data.payments]) {
      expect(chart.state === "ready" && chart.summary).toMatch(/^Sample data:/);
    }
  });
});

describe("AdminDashboard with preview fixtures (test harness only)", () => {
  const markup = render(previewAdminDashboard);

  it("presents the full reference composition", () => {
    expect(markup).toContain('href="/kyc"');
    expect(markup).toContain("Open KYC monitoring");
    expect(markup).toContain("12,480");
    expect(markup).toContain("+4.2%");
    expect(markup).toContain("vs previous 30 days");
    expect(markup).toContain("27 Oct – 25 Nov 2026 (UTC)");
    expect(markup).toContain("SafeHaven");
    expect(markup).not.toContain("Operational data is not connected yet");
  });

  it("gives charts a text summary, a legend and a data table", () => {
    expect(markup).toContain("<figcaption");
    expect(markup).toContain("successful payments rose from 3,120 to 4,210");
    expect(markup).toContain("<caption>New registrations data</caption>");
    expect(markup).toMatch(/<li[^>]*>.*?Successful<\/li>/);
    // A missing week is reported as missing, not as zero.
    expect(markup).toContain("<td>Not reported</td>");
  });
});

describe("AdminDashboard panel states", () => {
  it("distinguishes a real zero from unavailable", () => {
    const unavailable = {
      reason: "Not available yet.",
      state: "unavailable",
    } as const;
    const markup = render({
      ...previewAdminDashboard,
      kpis: {
        dailyActiveUsers: unavailable,
        paymentVolume: unavailable,
        recurringRevenue: unavailable,
        totalUsers: { state: "ready", value: "0" },
      },
    });
    expect(sectionState(markup, "kpi", "Total users")).toBe("ready");
    expect(markup).toContain(">0<");
    expect(sectionState(markup, "kpi", "Daily active users")).toBe(
      "unavailable",
    );
  });

  it("renders loading, error and empty states", () => {
    const markup = render({
      ...previewAdminDashboard,
      kpis: {
        ...previewAdminDashboard.kpis,
        dailyActiveUsers: { state: "loading" },
        paymentVolume: {
          message: "Payments could not be loaded.",
          state: "error",
        },
      },
      kycQueue: { state: "loading" },
      payments: { message: "Payments could not be loaded.", state: "error" },
      registrations: { state: "empty" },
      subscriptionsNeedingAttention: {
        message: "No subscriptions need attention.",
        state: "empty",
      },
    });
    expect(markup).toContain("Loading daily active users");
    expect(markup).toContain("Loading kyc queue");
    expect(markup).toContain("Couldn&#x27;t load");
    expect(markup).toContain("Chart unavailable");
    expect(markup).toContain("No data for this period.");
    expect(markup).toContain("No subscriptions need attention.");
    expect(markup).not.toContain("1,912");
  });
});

describe("preview fixtures", () => {
  it("are never imported by production modules", () => {
    const directory = fileURLToPath(new URL("..", import.meta.url));
    const files = readdirSync(directory, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      .filter((file) => !/\.(test|fixtures)\.tsx?$/.test(file));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = readFileSync(`${directory}/${file}`, "utf8");
      expect(source, file).not.toMatch(/preview\.fixtures/);
    }
  });
});

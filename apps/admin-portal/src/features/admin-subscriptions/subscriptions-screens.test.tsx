import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SubscriptionDetailScreen } from "./subscription-detail";
import { SubscriptionsScreen } from "./subscriptions-list";
import {
  DEFAULT_SUBSCRIPTION_FILTERS,
  SUBSCRIPTION_ACTIONS,
  availableSubscriptionActions,
  describeSubscriptionStatus,
  hasActiveSubscriptionFilters,
  parseSubscriptionFilters,
  subscriptionActionCopy,
  subscriptionFiltersToSearchParams,
} from "./subscriptions-model";
import {
  fixturePlanOptions,
  fixtureSubscriptionDetail,
  fixtureSubscriptionList,
  fixtureSubscriptionRows,
} from "./subscriptions-preview.fixtures";

/*
 * Preview harness for ADM-SUBSCRIPTIONS and ADM-SUBSCRIPTION-DETAIL.
 * Confirmation dialogs are portalled, so their copy is asserted through the
 * pure copy helpers; dialog semantics are covered by ui-core. Allocation
 * (ADM-ALLOCATE) is covered by `allocation.test.tsx` and its browser tests.
 */

const render = (node: ReactNode) => renderToStaticMarkup(node);
const noop = () => undefined;
const act = () => Promise.resolve();
const PLAN = "6a1f1b8e-6c1d-4f5e-9a1b-2c3d4e5f6a7b";

describe("subscription filters", () => {
  it("parses known values and drops unknown ones", () => {
    expect(
      parseSubscriptionFilters(
        new URLSearchParams(
          `q=ada&status=Active&owner=Robot&renewal=off&plan=${PLAN}`,
        ),
      ),
    ).toEqual({
      ownerType: "",
      plan: PLAN,
      renewal: "off",
      status: "Active",
    });
    // Unsupported statuses and non-GUID plans are dropped.
    expect(
      parseSubscriptionFilters(new URLSearchParams("status=PastDue&plan=p1")),
    ).toEqual(DEFAULT_SUBSCRIPTION_FILTERS);
  });

  it("round-trips and detects active filters", () => {
    const filters = {
      ...DEFAULT_SUBSCRIPTION_FILTERS,
      ownerType: "Tenant" as const,
      status: "Expired" as const,
    };
    const params = subscriptionFiltersToSearchParams(filters);
    expect(params.toString()).toBe("status=Expired&owner=Tenant");
    expect(parseSubscriptionFilters(params)).toEqual(filters);
    expect(hasActiveSubscriptionFilters(DEFAULT_SUBSCRIPTION_FILTERS)).toBe(
      false,
    );
  });
});

describe("SubscriptionsScreen", () => {
  it("renders search, four filters, owner chips and the reference columns", () => {
    const markup = render(
      <SubscriptionsScreen
        filters={DEFAULT_SUBSCRIPTION_FILTERS}
        onFiltersChange={noop}
        planOptions={fixturePlanOptions}
        state={fixtureSubscriptionList()}
      />,
    );
    expect(markup).toMatch(/<h1[^>]*>Subscriptions<\/h1>/);
    for (const label of ["Search", "Status", "Plan", "Owner", "Renewal"]) {
      // Reference chips label as "Status: Any"; search is announced only.
      expect(markup).toMatch(
        new RegExp(
          `>${label}(?: payments| subscriptions)?(?:<!-- -->)?:?</label>`,
        ),
      );
    }
    for (const header of [
      "Owner",
      "Type",
      "Tenant",
      "Plan",
      "Status",
      "Period end",
      "Next billing",
      "Auto-renew",
    ]) {
      expect(markup).toContain(`>${header}</th>`);
    }
    expect(markup).toMatch(/>User<\/span>/);
    expect(markup).toMatch(/>Tenant<\/span>/);
    expect(markup).toContain(">Cancels at period end</span>");
    expect(markup).toContain(">Scheduled</span>");
    // No text search in the admin API: the box stays, disabled with a reason.
    expect(markup).toContain("Search isn&#x27;t available");
    expect(markup).toContain(">Paused</span>");
    expect(markup).toContain("11 Feb 2026");
    expect(markup).not.toMatch(/<select[^>]*disabled=""/);
  });

  it("shows missing tenant and renewal as not available, not guessed", () => {
    const markup = render(
      <SubscriptionsScreen
        filters={DEFAULT_SUBSCRIPTION_FILTERS}
        state={fixtureSubscriptionList([fixtureSubscriptionRows[3]!])}
      />,
    );
    expect((markup.match(/>Not available</g) ?? []).length).toBe(3);
  });

  it("omits allocate and detail links while their routes do not exist", () => {
    const markup = render(
      <SubscriptionsScreen
        filters={DEFAULT_SUBSCRIPTION_FILTERS}
        state={fixtureSubscriptionList()}
      />,
    );
    expect(markup).not.toContain("<a ");
    expect(markup).not.toContain("Allocate subscription");
    expect(markup).toContain("Filtering is not available yet.");
    const linked = render(
      <SubscriptionsScreen
        allocateHref="/subscriptions/allocate"
        detailHref={(row) => `/subscriptions/${row.id}`}
        filters={DEFAULT_SUBSCRIPTION_FILTERS}
        state={fixtureSubscriptionList()}
      />,
    );
    expect(linked).toContain('href="/subscriptions/allocate"');
    expect(linked).toContain('href="/subscriptions/sub-fixture-1"');
  });

  it("distinguishes empty, filtered-empty, unavailable and forbidden", () => {
    expect(
      render(
        <SubscriptionsScreen
          filters={DEFAULT_SUBSCRIPTION_FILTERS}
          state={fixtureSubscriptionList([])}
        />,
      ),
    ).toContain("No subscriptions yet");
    expect(
      render(
        <SubscriptionsScreen
          filters={{ ...DEFAULT_SUBSCRIPTION_FILTERS, status: "Active" }}
          state={fixtureSubscriptionList([])}
        />,
      ),
    ).toContain("No subscriptions match these filters");
    const unavailable = render(
      <SubscriptionsScreen
        filters={DEFAULT_SUBSCRIPTION_FILTERS}
        state={{
          reason: "Needs the admin subscriptions API.",
          state: "unavailable",
        }}
      />,
    );
    expect(unavailable).toContain("Needs the admin subscriptions API.");
    expect(unavailable).not.toContain("No subscriptions yet");
    expect(
      render(
        <SubscriptionsScreen
          filters={DEFAULT_SUBSCRIPTION_FILTERS}
          state={{ state: "forbidden" }}
        />,
      ),
    ).toContain("Error 403");
  });
});

describe("subscription actions", () => {
  it("offers actions by reported state only", () => {
    const detail = fixtureSubscriptionDetail();
    expect(availableSubscriptionActions(detail)).toEqual([
      "cancelAtPeriodEnd",
      "cancelNow",
    ]);
    expect(
      availableSubscriptionActions({ ...detail, cancelAtPeriodEnd: true }),
    ).toEqual(["cancelNow"]);
    expect(
      availableSubscriptionActions({ ...detail, fulfillmentStatus: "Blocked" }),
    ).toContain("retryFulfillment");
    expect(
      availableSubscriptionActions({ ...detail, lifecycleStatus: "Cancelled" }),
    ).toEqual([]);
    expect(
      availableSubscriptionActions({ ...detail, lifecycleStatus: "Paused" }),
    ).toEqual([]);
  });

  it("uses distinct confirmations that never claim completion", () => {
    const detail = fixtureSubscriptionDetail();
    const copies = SUBSCRIPTION_ACTIONS.map((action) =>
      subscriptionActionCopy(action, detail),
    );
    expect(new Set(copies.map((copy) => copy.confirmLabel)).size).toBe(3);
    expect(new Set(copies.map((copy) => copy.title)).size).toBe(3);
    for (const copy of copies) {
      expect(
        `${copy.title} ${copy.description} ${copy.confirmLabel}`,
      ).not.toMatch(/\b(cancelled|retried|succeeded|completed|done)\b/i);
    }
    expect(subscriptionActionCopy("cancelNow", detail).tone).toBe("danger");
    expect(subscriptionActionCopy("retryFulfillment", detail).tone).toBe(
      "primary",
    );
  });

  it("maps lifecycle statuses and keeps unknown neutral", () => {
    expect(
      describeSubscriptionStatus({
        cancelAtPeriodEnd: false,
        lifecycleStatus: "Active",
      }),
    ).toEqual({ label: "Active", tone: "success" });
    expect(
      describeSubscriptionStatus({
        cancelAtPeriodEnd: false,
        lifecycleStatus: "Paused",
      }),
    ).toEqual({ label: "Paused", tone: "neutral" });
  });
});

describe("SubscriptionDetailScreen", () => {
  it("renders header, stat tiles, details, timeline and payments", () => {
    const markup = render(
      <SubscriptionDetailScreen
        onAction={act}
        state={{ record: fixtureSubscriptionDetail(), state: "ready" }}
      />,
    );
    expect(markup).toMatch(/<h1[^>]*>Fixture Standard · Fixture User 1<\/h1>/);
    expect(markup).toContain("User billing account · Tenant: Fixture Tenant");
    for (const text of [
      "Recurring amount",
      "per month",
      "11 Jan 2026 – 11 Feb 2026",
      "Auto-renew on",
      "Lifetime paid",
      "3 payments",
      "Paid purchase · Fixture Provider",
      'aria-label="Subscription status history"',
      "FIX-SUB-0002",
      ">Failed</span>",
      ">Successful</span>",
    ]) {
      expect(markup).toContain(text);
    }
    expect(markup).toMatch(/NGN\s45,000\.00/);
    expect(markup).toMatch(/<button[^>]*data-intent="cancelAtPeriodEnd"/);
    expect(markup).toMatch(/<button[^>]*data-intent="cancelNow"/);
    expect(markup).not.toMatch(/data-intent="retryFulfillment"/);
    expect(markup).not.toMatch(
      /<button[^>]*data-intent="cancelNow"[^>]*disabled=""/,
    );
    expect(markup).not.toMatch(/invoice|refunded/i);
  });

  it("disables actions with a reason without a handler", () => {
    const markup = render(
      <SubscriptionDetailScreen
        state={{
          record: fixtureSubscriptionDetail({ fulfillmentStatus: "Blocked" }),
          state: "ready",
        }}
      />,
    );
    for (const action of SUBSCRIPTION_ACTIONS) {
      expect(markup).toMatch(
        new RegExp(`<button[^>]*data-intent="${action}"[^>]*disabled=""`),
      );
    }
    expect(markup).toContain("This action is not available yet.");
  });

  it("marks the busy action and blocks the others", () => {
    const markup = render(
      <SubscriptionDetailScreen
        busyAction="cancelNow"
        onAction={act}
        state={{ record: fixtureSubscriptionDetail(), state: "ready" }}
      />,
    );
    expect(markup).toMatch(
      /<button[^>]*aria-busy="true"[^>]*data-intent="cancelNow"|data-intent="cancelNow"[^>]*aria-busy="true"/,
    );
    expect(markup).toMatch(
      /<button[^>]*data-intent="cancelAtPeriodEnd"[^>]*disabled=""/,
    );
  });

  it("shows missing figures as not available, never zero", () => {
    const markup = render(
      <SubscriptionDetailScreen
        state={{
          record: fixtureSubscriptionDetail({
            lifetimePaid: null,
            nextBillingAtUtc: null,
            payments: null,
            planPrice: null,
            statusHistory: null,
          }),
          state: "ready",
        }}
      />,
    );
    expect(markup).toContain("Not available yet.");
    expect(markup).toContain("No next billing date reported.");
    expect(markup).toContain("Payment history is not available");
    expect(markup).toContain("Status history is not available");
    expect(markup).not.toMatch(/NGN\s0\.00/);
  });

  it("renders cancellation-scheduled and ended states without cancel actions", () => {
    const scheduled = render(
      <SubscriptionDetailScreen
        onAction={act}
        state={{
          record: fixtureSubscriptionDetail({ cancelAtPeriodEnd: true }),
          state: "ready",
        }}
      />,
    );
    expect(scheduled).toContain(">Cancels at period end</span>");
    expect(scheduled).not.toMatch(/data-intent="cancelAtPeriodEnd"/);
    const ended = render(
      <SubscriptionDetailScreen
        onAction={act}
        state={{
          record: fixtureSubscriptionDetail({ lifecycleStatus: "Cancelled" }),
          state: "ready",
        }}
      />,
    );
    expect(ended).not.toContain("data-intent=");
  });

  it("renders loading, not found, unavailable and forbidden states", () => {
    expect(
      render(<SubscriptionDetailScreen state={{ state: "loading" }} />),
    ).toContain("Loading subscription");
    expect(
      render(<SubscriptionDetailScreen state={{ state: "notFound" }} />),
    ).toContain("Subscription not found");
    expect(
      render(
        <SubscriptionDetailScreen
          state={{
            reason: "Needs the admin subscriptions API.",
            state: "unavailable",
          }}
        />,
      ),
    ).toContain("Needs the admin subscriptions API.");
    expect(
      render(<SubscriptionDetailScreen state={{ state: "forbidden" }} />),
    ).toContain("Error 403");
  });
});

describe("production boundary", () => {
  const sourceRoot = fileURLToPath(new URL("../..", import.meta.url));

  function productionFiles(directory: string): string[] {
    return readdirSync(directory).flatMap((entry) => {
      const path = join(directory, entry);
      if (statSync(path).isDirectory()) return productionFiles(path);
      return /\.tsx?$/.test(entry) && !/\.(test|fixtures)\.tsx?$/.test(entry)
        ? [path]
        : [];
    });
  }

  it("never imports the preview fixtures from production modules", () => {
    for (const file of productionFiles(sourceRoot)) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(
        /subscriptions-preview\.fixtures/,
      );
    }
  });

  it("publishes the list, detail and allocation live", () => {
    const live = [
      ["subscriptions", "page.tsx"],
      ["subscriptions", "[subscriptionId]", "page.tsx"],
    ];
    for (const route of live) {
      expect(readFileSync(join(sourceRoot, "app", ...route), "utf8")).toMatch(
        /features\/admin-subscriptions\/subscriptions-live"/,
      );
    }
    const allocate = ["subscriptions", "allocate", "page.tsx"];
    expect(readFileSync(join(sourceRoot, "app", ...allocate), "utf8")).toMatch(
      /features\/admin-subscriptions\/allocate-live"/,
    );
    expect(
      readFileSync(join(sourceRoot, "config", "navigation.ts"), "utf8"),
    ).toMatch(/"\/subscriptions"/);
    const published = [...live, allocate].map((route) =>
      join(sourceRoot, "app", ...route),
    );
    for (const file of productionFiles(join(sourceRoot, "app"))) {
      if (published.includes(file)) continue;
      expect(readFileSync(file, "utf8"), file).not.toMatch(
        /features\/admin-(subscriptions|billing-shared)/,
      );
    }
  });

  it("live modules use API packages, never transport, backend URLs or demo data", () => {
    for (const file of productionFiles(
      join(sourceRoot, "features", "admin-subscriptions"),
    )) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(
        /(?<![A-Za-z])fetch\(|\/api\/v1|server-api|NEXT_PUBLIC/,
      );
      expect(source, file).not.toMatch(/-demo(-data)?"|DemoDataScope/);
    }
  });

  it("keeps the allocation screen and model free of API hooks (CAF-FE-016)", () => {
    for (const name of [
      "allocate-screen.tsx",
      "allocation-model.ts",
      "allocation-mappers.ts",
    ]) {
      const source = readFileSync(
        join(sourceRoot, "features", "admin-subscriptions", name),
        "utf8",
      );
      expect(source, name).not.toMatch(/@template\/api-react/);
    }
    expect(
      readdirSync(join(sourceRoot, "features", "admin-subscriptions")),
    ).not.toContain("allocate-demo.tsx");
  });
});

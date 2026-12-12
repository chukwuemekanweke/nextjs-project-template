import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  mapAdminPlan,
  NO_PLAN_CURRENCY_REASON,
  planCurrencyOptions,
  planListState,
} from "./plans-live";
import {
  planActivationCopy,
  planBackendAliases,
  planFormDefaults,
  planFormSchema,
  planIntentFromValues,
  planPriceLines,
  type PlanFormContext,
  type PlanFormValues,
} from "./plans-model";
import { PlanEditor, PlansScreen } from "./plans-screen";
import { fixturePlan, fixturePlanList } from "./plans-preview.fixtures";
import { ApiError } from "@template/api-client";

/*
 * Plans view model, mapping and static rendering. The drawer is portalled,
 * so its content (`PlanEditor`) is rendered directly; the save and
 * activation flows are covered by `plans-screen.browser.test.tsx`.
 */

const render = (node: ReactNode) => renderToStaticMarkup(node);
const noop = () => undefined;
const save = () => Promise.resolve();
const NGN = "11111111-1111-4111-8111-111111111111";
const XOF = "22222222-2222-4222-8222-222222222222";
const currencies = {
  options: [{ label: "NGN", value: NGN }],
  state: "ready",
} as const;
const codes: Record<string, string> = { [XOF]: "XOF", [NGN]: "NGN" };
const createContext: PlanFormContext = {
  currencyCodeFor: (id) => codes[id],
  mode: "create",
};

function values(overrides: Partial<PlanFormValues> = {}): PlanFormValues {
  return {
    ...planFormDefaults(undefined, NGN),
    code: "PRO-2026",
    features: [{ value: " Unlimited projects " }],
    monthlyPrice: "15,000.50",
    name: " Pro ",
    ...overrides,
  };
}

const issues = (context: PlanFormContext, input: PlanFormValues) => {
  const result = planFormSchema(context).safeParse(input);
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((issue) => [
          issue.path.join("."),
          issue.message,
        ]),
      );
};

describe("plan form", () => {
  it("builds an exact actual-amount create request from valid values", () => {
    expect(issues(createContext, values())).toEqual({});
    expect(planIntentFromValues(values(), createContext)).toEqual({
      request: {
        code: "PRO-2026",
        currencyId: NGN,
        features: ["Unlimited projects"],
        isActive: true,
        name: "Pro",
        // "15,000.50" is sent as 15000.5: never multiplied into minor units.
        prices: [{ billingInterval: "Monthly", price: 15_000.5 }],
      },
      type: "create",
    });
  });

  it("accepts zero and respects each currency's precision", () => {
    expect(issues(createContext, values({ monthlyPrice: "0" }))).toEqual({});
    expect(
      planIntentFromValues(values({ monthlyPrice: "0" }), createContext)
        ?.request.prices,
    ).toEqual([{ billingInterval: "Monthly", price: 0 }]);
    expect(
      issues(createContext, values({ currencyId: XOF, monthlyPrice: "10.5" })),
    ).toEqual({ monthlyPrice: "Enter a whole amount." });
    expect(
      issues(createContext, values({ monthlyPrice: "1.005" })),
    ).toMatchObject({
      monthlyPrice: "Enter an amount with up to 2 decimal places.",
    });
  });

  it("uses the directory's authoritative decimal places for prices", () => {
    const withPlaces = (
      places: number | null | undefined,
    ): PlanFormContext => ({
      ...createContext,
      decimalPlacesFor: () => places,
    });
    expect(issues(withPlaces(2), values({ monthlyPrice: "1500.50" }))).toEqual(
      {},
    );
    expect(
      planIntentFromValues(values({ monthlyPrice: "1500.50" }), withPlaces(2))
        ?.request.prices,
    ).toEqual([{ billingInterval: "Monthly", price: 1500.5 }]);
    expect(issues(withPlaces(0), values({ monthlyPrice: "1500.50" }))).toEqual({
      monthlyPrice: "Enter a whole amount.",
    });
    // Unknown backend precision is never assumed to be two places.
    expect(issues(withPlaces(null), values({ monthlyPrice: "1500" }))).toEqual({
      monthlyPrice:
        "This currency's precision is unknown, so prices can't be entered.",
    });
    expect(
      planIntentFromValues(values({ monthlyPrice: "1500" }), withPlaces(null)),
    ).toBeNull();
    // Too many significant digits to send as an exact JSON number.
    expect(
      issues(withPlaces(2), values({ monthlyPrice: "90071992547409.93" })),
    ).toEqual({ monthlyPrice: "That amount is too large." });
  });

  it("edits a decimal price without rescaling it", () => {
    const plan = fixturePlan(1, {
      prices: [
        { billingInterval: "Monthly", price: 1500.5 },
        { billingInterval: "Yearly", price: "15000.500000000" },
      ],
    });
    const context: PlanFormContext = {
      currencyCodeFor: () => "NGN",
      decimalPlacesFor: () => 2,
      mode: "edit",
      requiredIntervals: ["Monthly", "Yearly"],
    };
    const defaults = planFormDefaults(plan, "", 2);
    expect(defaults).toMatchObject({
      monthlyPrice: "1500.50",
      yearlyPrice: "15000.50",
    });
    // Saving unchanged values sends the same actual amounts back.
    expect(
      planIntentFromValues(defaults, { ...context, planId: plan.id })?.request
        .prices,
    ).toEqual([
      { billingInterval: "Monthly", price: 1500.5 },
      { billingInterval: "Yearly", price: 15000.5 },
    ]);
    expect(
      planPriceLines(plan).map((line) => line.replace(/\s/g, " ")),
    ).toEqual(["NGN 1,500.50 / month", "NGN 15,000.50 / year"]);
  });

  it("validates the backend's code, name, price and feature rules", () => {
    expect(
      issues(
        createContext,
        values({
          code: "PRO PLAN",
          features: [{ value: "  " }],
          monthlyPrice: "-5",
          name: "",
        }),
      ),
    ).toEqual({
      code: "Use letters, digits, hyphens or underscores only.",
      "features.0.value": "Fill in or remove this feature.",
      monthlyPrice: "Prices can't be negative.",
      name: "Enter a plan name.",
    });
    expect(
      issues(createContext, values({ code: "x".repeat(51) })),
    ).toMatchObject({ code: "Use 50 characters or fewer." });
    expect(
      issues(createContext, values({ currencyId: "", monthlyPrice: "" })),
    ).toEqual({ currencyId: "Choose a currency." });
    expect(issues(createContext, values({ monthlyPrice: "" }))).toEqual({
      monthlyPrice: "Enter at least one price.",
    });
  });

  it("keeps every interval an existing plan offers and omits immutable fields", () => {
    const plan = fixturePlan(2);
    const context: PlanFormContext = {
      currencyCodeFor: (id) => (id === plan.currencyId ? "NGN" : undefined),
      mode: "edit",
      requiredIntervals: ["Monthly", "Yearly"],
    };
    const defaults = planFormDefaults(plan);
    expect(defaults).toMatchObject({
      code: "FIXTURE_2",
      monthlyPrice: "10000.00",
      yearlyPrice: "100000.00",
    });
    expect(issues(context, { ...defaults, yearlyPrice: "" })).toEqual({
      yearlyPrice:
        "This plan already offers yearly billing, so it needs a price.",
    });
    expect(
      planIntentFromValues(
        { ...defaults, description: "", features: [] },
        { ...context, planId: plan.id },
      ),
    ).toEqual({
      planId: plan.id,
      request: {
        name: plan.name,
        prices: [
          { billingInterval: "Monthly", price: 10_000 },
          { billingInterval: "Yearly", price: 100_000 },
        ],
      },
      type: "update",
    });
  });

  it("maps indexed backend fields to the inputs that were sent", () => {
    const intent = planIntentFromValues(
      values({ monthlyPrice: "", yearlyPrice: "100" }),
      createContext,
    );
    if (!intent) throw new Error("expected an intent");
    expect(planBackendAliases(intent)).toMatchObject({
      "Features[0]": "features.0.value",
      "Prices[0].Price": "yearlyPrice",
    });
  });

  it("explains what deactivation keeps", () => {
    expect(
      planActivationCopy({ isActive: false, plan: fixturePlan(1) }),
    ).toMatchObject({
      description: expect.stringContaining("Existing subscriptions"),
      tone: "danger",
    });
  });
});

describe("plan mapping", () => {
  const response = {
    code: "PRO",
    createdAtUtc: "2026-11-01T00:00:00Z",
    currencyCode: "NGN",
    currencyId: NGN,
    description: null,
    features: null,
    id: "p1",
    isActive: false,
    name: "Pro",
    prices: [{ billingInterval: "Monthly", price: "2500" }],
  };

  it("never invents subscriber counts", () => {
    expect(mapAdminPlan(response)).toMatchObject({
      features: [],
      subscriberCount: null,
    });
  });

  it("derives currency choices only from existing plans", () => {
    expect(planCurrencyOptions([])).toEqual({
      reason: NO_PLAN_CURRENCY_REASON,
      state: "unavailable",
    });
    expect(
      planCurrencyOptions([mapAdminPlan(response), mapAdminPlan(response)]),
    ).toEqual({ options: [{ label: "NGN", value: NGN }], state: "ready" });
  });

  it("names the read permission on 403 and never falls back to samples", () => {
    expect(
      planListState({
        error: new ApiError({
          kind: "forbidden",
          safeMessage: "Forbidden",
          status: 403,
        }),
        isPending: false,
      }),
    ).toEqual({ permission: "subscriptions.read", state: "forbidden" });
    expect(
      planListState({
        error: new ApiError({ kind: "server", safeMessage: "Down." }),
        isPending: false,
      }),
    ).toEqual({ message: "Down.", state: "error" });
  });
});

describe("PlansScreen", () => {
  it("renders the reference columns, statuses, prices and row actions", () => {
    const markup = render(
      <PlansScreen
        onSavePlan={save}
        onSetActivation={save}
        state={fixturePlanList()}
      />,
    );
    expect(markup).toMatch(/<h1[^>]*>Plans<\/h1>/);
    for (const header of [
      "Plan",
      "Price",
      "Currency",
      "Status",
      "Subscribers",
    ]) {
      expect(markup).toContain(`>${header}</th>`);
    }
    expect(markup).toContain("FIXTURE_1");
    expect(markup).toMatch(/NGN\s5,000\.00 \/ month/);
    expect(markup).toMatch(/NGN\s50,000\.00 \/ year/);
    expect(markup).toContain(">Inactive</span>");
    expect(markup).toContain(">Not available<");
    expect(markup).toContain(
      'Edit<span class="sr-only"> Fixture Plan 1</span>',
    );
    expect(markup).toContain(
      'Deactivate<span class="sr-only"> Fixture Plan 1</span>',
    );
    expect(markup).toContain(
      'Activate<span class="sr-only"> Fixture Legacy</span>',
    );
    expect(markup).not.toContain('aria-label="Plans pages"');
  });

  it("renders empty, loading, error and forbidden states", () => {
    expect(render(<PlansScreen state={fixturePlanList([])} />)).toContain(
      "No plans yet",
    );
    expect(render(<PlansScreen state={{ state: "loading" }} />)).toContain(
      "Loading plans",
    );
    expect(
      render(<PlansScreen onRetry={noop} state={{ state: "error" }} />),
    ).toContain('role="alert"');
    expect(
      render(
        <PlansScreen
          state={{ permission: "subscriptions.read", state: "forbidden" }}
        />,
      ),
    ).toContain("Error 403");
  });

  it("explains why a plan can't be created", () => {
    const markup = render(
      <PlansScreen
        createUnavailableReason={NO_PLAN_CURRENCY_REASON}
        onSavePlan={save}
        state={fixturePlanList([])}
      />,
    );
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>.*New plan/s);
    expect(markup).toContain("A currency directory is not available.");
  });

  it("does not render the reference price-change claim", () => {
    const markup = render(<PlansScreen state={fixturePlanList()} />);
    expect(markup).not.toContain("keep the price they were purchased at");
  });
});

describe("PlanEditor", () => {
  // Registered values are applied after mount; `plans-screen.browser.test`
  // covers the populated fields.
  it("marks the code and currency immutable when editing", () => {
    const markup = render(
      <PlanEditor
        onCancel={noop}
        onSubmit={save}
        plan={fixturePlan(2)}
        title="Edit Fixture Plan 2"
      />,
    );
    expect(markup).toContain('data-plan-editor="edit"');
    expect(markup).toMatch(/<h2[^>]*>Edit Fixture Plan 2<\/h2>/);
    expect(markup).toContain('readOnly=""');
    expect(markup).toContain("Codes can&#x27;t change after creation.");
    expect(markup).toContain("A plan&#x27;s currency can&#x27;t change.");
    expect(markup).toContain('aria-label="Feature 1"');
    expect(markup).toContain('aria-label="Remove feature 2"');
    // Activation is its own step-up action, not part of the edit.
    expect(markup).not.toContain('role="switch"');
    expect(markup).toContain('aria-label="Close plan editor"');
  });

  it("disables saving with a reason when no handler is supplied", () => {
    const markup = render(<PlanEditor onCancel={noop} title="New plan" />);
    expect(markup).toContain('data-plan-editor="create"');
    expect(markup).toMatch(/<button[^>]*data-intent="create"[^>]*disabled=""/);
    expect(markup).toContain("This action is not available yet.");
  });

  it("offers currencies and activation on create", () => {
    expect(
      render(<PlanEditor onCancel={noop} onSubmit={save} title="New plan" />),
    ).toContain("Currencies are not available yet.");
    const ready = render(
      <PlanEditor
        currencyOptions={currencies}
        onCancel={noop}
        onSubmit={save}
        title="New plan"
      />,
    );
    expect(ready).toContain(`<option value="${NGN}">NGN</option>`);
    expect(ready).toMatch(/role="switch"[^>]*aria-checked="true"/);
    expect(ready).not.toMatch(/saved|created/i);
  });

  it("formats price lines per interval", () => {
    expect(planPriceLines(fixturePlan(1, { prices: [] }))).toEqual([]);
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

  it("never imports the preview fixtures or the public plan read", () => {
    for (const file of productionFiles(sourceRoot)) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/plans-preview\.fixtures/);
    }
    for (const file of productionFiles(
      join(sourceRoot, "features", "admin-plans"),
    )) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(
        /listSubscriptionPlans\(|useSubscriptionPlans\(|api-client\/subscriptions"/,
      );
      // Features use the API packages, never transport or backend URLs.
      expect(source, file).not.toMatch(
        /(?<![A-Za-z])fetch\(|\/api\/v1|server-api/,
      );
    }
  });

  it("publishes /plans through the live composition only", () => {
    const page = readFileSync(
      join(sourceRoot, "app", "plans", "page.tsx"),
      "utf8",
    );
    expect(page).toMatch(/features\/admin-plans\/plans-live"/);
    expect(
      readFileSync(join(sourceRoot, "config", "navigation.ts"), "utf8"),
    ).toMatch(/"\/plans"/);
    for (const file of productionFiles(join(sourceRoot, "app"))) {
      if (file.endsWith(join("plans", "page.tsx"))) continue;
      expect(readFileSync(file, "utf8"), file).not.toMatch(
        /features\/admin-plans/,
      );
    }
  });
});

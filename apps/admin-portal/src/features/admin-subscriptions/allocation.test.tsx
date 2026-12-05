import { ApiError } from "@template/api-client";
import { applyBackendValidation } from "@template/forms";
import type { AdminSubscriptionPlanResponse } from "@template/api-client/admin-subscription-plans";
import type { AdminUserListItem } from "@template/api-client/admin-users";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AllocateScreen, AllocationConfirmContent } from "./allocate-screen";
import { toAllocationPlans, toAllocationUsers } from "./allocation-mappers";
import {
  ALLOCATION_BACKEND_ALIASES,
  ALLOCATION_FORM_FIELDS,
  EMPTY_ALLOCATION_DRAFT,
  allocationFormSchema,
  allocationSummary,
  changeOwnerType,
  changePlan,
  changeTenant,
  decideAllocation,
  describeAllocationFailure,
  isIsoDate,
  nextAllocationAttempt,
  utcDayStart,
  utcToday,
  validateAllocation,
  type AllocationDraft,
} from "./allocation-model";
import {
  FIXTURE_PLAN_PREMIUM_ID,
  FIXTURE_PLAN_STANDARD_ID,
  FIXTURE_STAKEHOLDER_ID,
  FIXTURE_TENANT_ID,
  FIXTURE_TENANT_TWO_ID,
  fixtureAllocationPlans as plans,
  fixtureAllocationTenants,
  fixtureAllocationUsers,
  readyLookup,
} from "./subscriptions-preview.fixtures";

/*
 * Allocation model, mappers and static screen states (CAF-FE-016).
 * Interactions (review, verification, retries) run in
 * `allocate-screen.browser.test.tsx` and `allocate-live.browser.test.tsx`.
 */

const TODAY = "2026-12-05";
const tenant = fixtureAllocationTenants[0]!;
const user = fixtureAllocationUsers[0]!;

const tenantDraft: AllocationDraft = {
  ...EMPTY_ALLOCATION_DRAFT,
  billingInterval: "Monthly",
  planId: FIXTURE_PLAN_STANDARD_ID,
  reason: "  Partner onboarding  ",
  tenant,
};
const userDraft: AllocationDraft = {
  ...tenantDraft,
  ownerType: "Stakeholder",
  user,
};

describe("allocation validation", () => {
  it("accepts a complete tenant or user allocation", () => {
    expect(validateAllocation(tenantDraft, plans, TODAY)).toEqual({});
    expect(validateAllocation(userDraft, plans, TODAY)).toEqual({});
  });

  it("requires tenant, plan, interval and reason; dates are optional", () => {
    expect(
      validateAllocation(
        { ...EMPTY_ALLOCATION_DRAFT, ownerType: "Stakeholder" },
        plans,
        TODAY,
      ),
    ).toEqual({
      planId: "Choose a plan.",
      reason: "Enter a reason. It is recorded in audit history.",
      tenant: "Choose a tenant.",
      user: "Choose a user in this tenant.",
    });
    expect(
      validateAllocation(
        {
          ...tenantDraft,
          billingInterval: "",
          planId: FIXTURE_PLAN_PREMIUM_ID,
        },
        plans,
        TODAY,
      ).billingInterval,
    ).toBe("Choose a billing interval.");
  });

  it("rejects a blank reason and one over the backend's 1000 characters", () => {
    expect(
      validateAllocation({ ...tenantDraft, reason: "   " }, plans, TODAY)
        .reason,
    ).toMatch(/Enter a reason/);
    expect(
      validateAllocation(
        { ...tenantDraft, reason: "x".repeat(1001) },
        plans,
        TODAY,
      ).reason,
    ).toBe("Use 1000 characters or fewer.");
    expect(
      validateAllocation(
        { ...tenantDraft, reason: ` ${"x".repeat(1000)} ` },
        plans,
        TODAY,
      ),
    ).toEqual({});
  });

  it("only accepts an active plan and an interval it offers", () => {
    expect(
      validateAllocation({ ...tenantDraft, planId: "retired" }, plans, TODAY)
        .planId,
    ).toMatch(/no longer available/);
    expect(
      validateAllocation(
        { ...tenantDraft, billingInterval: "Yearly" },
        plans,
        TODAY,
      ).billingInterval,
    ).toBe("This plan does not offer that interval.");
  });

  it("requires a future start and an end after the start or today", () => {
    const errors = (patch: Partial<AllocationDraft>) =>
      validateAllocation({ ...tenantDraft, ...patch }, plans, TODAY);
    expect(errors({ startDate: TODAY }).startDate).toMatch(/later day/);
    expect(errors({ startDate: "2026-02-30" }).startDate).toBe(
      "Enter a valid date.",
    );
    expect(errors({ startDate: "2027-01-01" })).toEqual({});
    expect(
      errors({ endDate: "2027-01-01", startDate: "2027-01-01" }).endDate,
    ).toBe("End after the start date.");
    expect(errors({ endDate: TODAY }).endDate).toBe("End after today.");
    expect(errors({ endDate: "2027-03-01" })).toEqual({});
    expect(isIsoDate("2028-02-29")).toBe(true);
  });

  it("reports the same rules through the form schema", () => {
    const result = allocationFormSchema(plans, TODAY).safeParse({
      ...tenantDraft,
      reason: " ",
      tenant: null,
    });
    expect(result.success).toBe(false);
    expect(
      result.error?.issues.map((issue) => [
        issue.path.join("."),
        issue.message,
      ]),
    ).toEqual([
      ["tenant", "Choose a tenant."],
      ["reason", "Enter a reason. It is recorded in audit history."],
    ]);
    expect(
      allocationFormSchema(plans, TODAY).safeParse(tenantDraft).success,
    ).toBe(true);
  });

  it("rejects a user picked in another tenant", () => {
    expect(
      validateAllocation(
        {
          ...userDraft,
          tenant: { id: FIXTURE_TENANT_TWO_ID, name: "Fixture Tenant Two" },
        },
        plans,
        TODAY,
      ).user,
    ).toMatch(/not in the selected tenant/);
  });
});

describe("allocation request", () => {
  it("builds a tenant-owned request without a stakeholder", () => {
    const decision = decideAllocation(tenantDraft, plans, false, TODAY);
    expect(decision.kind).toBe("confirm");
    if (decision.kind !== "confirm") return;
    expect(decision.intent.request).toEqual({
      allocationSource: "AdminAllocation",
      autoRenew: false,
      billingAccountOwnerType: "Tenant",
      billingInterval: "Monthly",
      planId: FIXTURE_PLAN_STANDARD_ID,
      reason: "Partner onboarding",
      tenantId: FIXTURE_TENANT_ID,
    });
    expect(decision.intent.title).toBe(
      "Allocate Fixture Standard to Fixture Tenant",
    );
  });

  it("builds a stakeholder-owned request with the stakeholder id and UTC dates", () => {
    const decision = decideAllocation(
      { ...userDraft, endDate: "2027-06-01", startDate: "2027-01-01" },
      plans,
      false,
      TODAY,
    );
    if (decision.kind !== "confirm") throw new Error("expected confirm");
    expect(decision.intent.request).toMatchObject({
      billingAccountOwnerType: "Stakeholder",
      endAtUtc: "2027-06-01T00:00:00Z",
      stakeholderId: FIXTURE_STAKEHOLDER_ID,
      startAtUtc: "2027-01-01T00:00:00Z",
    });
    expect(decision.intent.request).not.toHaveProperty("userId");
  });

  it("blocks while pending and reports invalid fields", () => {
    expect(decideAllocation(tenantDraft, plans, true, TODAY)).toEqual({
      kind: "blocked",
    });
    expect(
      decideAllocation(EMPTY_ALLOCATION_DRAFT, plans, false, TODAY).kind,
    ).toBe("invalid");
  });

  it("serializes UTC days without local-time shifts", () => {
    expect(utcDayStart("2027-01-01")).toBe("2027-01-01T00:00:00Z");
    expect(utcToday(new Date("2026-12-05T23:30:00-05:00"))).toBe("2026-12-06");
  });
});

describe("dependent fields", () => {
  it("clears the user when the owner type or tenant changes", () => {
    expect(changeOwnerType(userDraft, "Tenant").user).toBeNull();
    expect(
      changeTenant(userDraft, { id: FIXTURE_TENANT_TWO_ID, name: "Two" }).user,
    ).toBeNull();
    expect(changeTenant(userDraft, tenant).user).toBe(user);
  });

  it("keeps an interval the new plan offers and clears one it does not", () => {
    const yearly = {
      ...tenantDraft,
      billingInterval: "Yearly",
      planId: FIXTURE_PLAN_PREMIUM_ID,
    };
    expect(
      changePlan(yearly, FIXTURE_PLAN_STANDARD_ID, plans).billingInterval,
    ).toBe("Monthly");
    expect(
      changePlan(
        { ...tenantDraft, billingInterval: "" },
        FIXTURE_PLAN_PREMIUM_ID,
        plans,
      ).billingInterval,
    ).toBe("");
    expect(
      changePlan(
        { ...tenantDraft, billingInterval: "Monthly" },
        FIXTURE_PLAN_PREMIUM_ID,
        plans,
      ).billingInterval,
    ).toBe("Monthly");
    expect(changePlan(yearly, "", plans).billingInterval).toBe("");
  });
});

describe("allocation summary", () => {
  it("names every requested value, never a payment, renewal or invented end", () => {
    const rows = Object.fromEntries(
      allocationSummary(userDraft, plans).map((row) => [row.label, row.value]),
    );
    expect(rows).toEqual({
      "Auto-renew": "Off · allocations never renew",
      "Billing interval": "Monthly",
      Ends: "After one billing interval (set by the backend)",
      Owner: "Fixture User 1 · user1@fixture.test (User)",
      Payment: "None · complimentary, no charge",
      Plan: "Fixture Standard",
      Reason: "Partner onboarding",
      Source: "Administrative allocation",
      Starts: "Immediately when confirmed",
      Tenant: "Fixture Tenant",
    });
    const dated = Object.fromEntries(
      allocationSummary(
        { ...tenantDraft, endDate: "2027-06-01", startDate: "2027-01-01" },
        plans,
      ).map((row) => [row.label, row.value]),
    );
    expect(dated.Starts).toBe("2027-01-01 00:00 UTC (scheduled)");
    expect(dated.Ends).toBe("2027-06-01 00:00 UTC");
  });
});

describe("idempotency key", () => {
  const request = { ...decideRequest(tenantDraft) };
  let keys = 0;
  const createKey = () => `key-${++keys}`;

  function decideRequest(draft: AllocationDraft) {
    const decision = decideAllocation(draft, plans, false, TODAY);
    if (decision.kind !== "confirm") throw new Error("expected confirm");
    return decision.intent.request;
  }

  it("stays stable for an unchanged request and changes for a different one", () => {
    const first = nextAllocationAttempt(null, request, createKey);
    const retry = nextAllocationAttempt(first, { ...request }, createKey);
    expect(retry).toBe(first);
    const changed = nextAllocationAttempt(
      first,
      decideRequest({ ...tenantDraft, reason: "Other reason" }),
      createKey,
    );
    expect(changed.idempotencyKey).not.toBe(first.idempotencyKey);
    const owner = nextAllocationAttempt(
      first,
      decideRequest(userDraft),
      createKey,
    );
    expect(owner.idempotencyKey).not.toBe(first.idempotencyKey);
  });

  it("ignores whitespace the request already trims", () => {
    const first = nextAllocationAttempt(null, request, createKey);
    expect(
      nextAllocationAttempt(
        first,
        decideRequest({ ...tenantDraft, reason: "Partner onboarding   " }),
        createKey,
      ),
    ).toBe(first);
  });
});

describe("allocation failures", () => {
  const apiError = (
    status: number,
    kind: ConstructorParameters<typeof ApiError>[0]["kind"],
    extra: Partial<ConstructorParameters<typeof ApiError>[0]> = {},
  ) => new ApiError({ kind, safeMessage: "x", status, ...extra });

  it("hands backend validation errors to the form fields", () => {
    const error = apiError(400, "validation", {
      validationErrors: {
        BillingInterval: ["Not offered."],
        EndAtUtc: ["EndAtUtc must be later than the entitlement start."],
        StakeholderId: ["Required."],
      },
    });
    const failure = describeAllocationFailure(error);
    expect(failure.invalidFields).toBe(true);
    expect(failure.verifyAgain).toBe(false);
    expect(failure.message).toMatch(/highlighted fields/);
    const placed: Record<string, string | undefined> = {};
    const unmapped = applyBackendValidation<AllocationDraft>(
      error,
      (name, value) => {
        placed[name] = value.message;
      },
      ALLOCATION_FORM_FIELDS,
      ALLOCATION_BACKEND_ALIASES,
    );
    expect(unmapped).toEqual([]);
    expect(placed).toEqual({
      billingInterval: "Not offered.",
      endDate: "EndAtUtc must be later than the entitlement start.",
      user: "Required.",
    });
  });

  it.each([
    [404, "not-found", /plan or the selected owner no longer exists/, true],
    [409, "conflict", /overlapping period/, false],
    [422, "validation", /no longer active, or the user does not belong/, true],
    [403, "forbidden", /role can't allocate/, false],
  ] as const)(
    "explains a %i rejection and closes the verification",
    (status, kind, message, reload) => {
      const failure = describeAllocationFailure(apiError(status, kind));
      expect(failure.message).toMatch(message);
      expect(failure.verifyAgain).toBe(false);
      expect(failure.reloadChoices).toBe(reload);
    },
  );

  it.each([
    [404, "not-found", "subscription_plan_not_found", /plan no longer exists/],
    [
      404,
      "not-found",
      "billing_account_owner_not_found",
      /owner no longer exists/,
    ],
    [
      422,
      "validation",
      "subscription_plan_inactive",
      /plan is no longer active/,
    ],
    [
      422,
      "validation",
      "owner_tenant_mismatch",
      /does not belong to the selected tenant/,
    ],
    [
      409,
      "conflict",
      "subscription_entitlement_conflict",
      /overlapping period/,
    ],
    [
      409,
      "conflict",
      "idempotency_key_reused",
      /earlier allocation with different details/,
    ],
  ] as const)(
    "names the exact cause of a %i %s problem",
    (status, kind, code, message) => {
      const failure = describeAllocationFailure(
        apiError(status, kind, { code }),
      );
      expect(failure.message).toMatch(message);
      expect(failure.verifyAgain).toBe(false);
    },
  );

  it("falls back to the status message for an unknown code", () => {
    expect(
      describeAllocationFailure(
        apiError(409, "conflict", { code: "some_future_code" }),
      ).message,
    ).toMatch(/overlapping period, or this request conflicts/);
  });

  it("keeps verifying for step-up failures, distinct from a role 403", () => {
    const failure = describeAllocationFailure(
      apiError(403, "forbidden", { code: "mfa_proof_consumed" }),
    );
    expect(failure.verifyAgain).toBe(true);
    expect(failure.message).not.toMatch(/role/);
    expect(
      describeAllocationFailure(
        apiError(401, "unauthorized", { code: "mfa_verification_failed" }),
      ).message,
    ).toMatch(/code wasn't accepted/);
  });

  it("treats a network failure as ambiguous and safe to retry", () => {
    const failure = describeAllocationFailure(
      new ApiError({ kind: "network", safeMessage: "offline" }),
    );
    expect(failure.verifyAgain).toBe(true);
    expect(failure.message).toMatch(/never allocated twice/);
  });
});

describe("allocation mappers", () => {
  const plan = (
    patch: Partial<AdminSubscriptionPlanResponse>,
  ): AdminSubscriptionPlanResponse => ({
    code: "P",
    createdAtUtc: "2026-01-01T00:00:00Z",
    currencyCode: "NGN",
    currencyId: "c",
    id: "p1",
    isActive: true,
    name: "Plan",
    prices: [
      { billingInterval: "Monthly", price: 100 },
      { billingInterval: "Yearly", price: 1000 },
    ],
    ...patch,
  });

  it("offers active plans with the intervals their prices list", () => {
    expect(
      toAllocationPlans([
        plan({}),
        plan({ id: "p2", isActive: false }),
        plan({ id: "p3", prices: [{ billingInterval: "Weekly", price: 1 }] }),
      ]),
    ).toEqual([{ id: "p1", intervals: ["Monthly", "Yearly"], name: "Plan" }]);
  });

  it("maps users to their stakeholder in the tenant only", () => {
    const item = (patch: Partial<AdminUserListItem>): AdminUserListItem => ({
      createdAtUtc: "2026-01-01T00:00:00Z",
      email: "ada@example.test",
      emailConfirmed: true,
      isAdministrativelyLocked: false,
      kyc: null,
      roles: [],
      stakeholder: {
        avatarUrl: null,
        firstName: "Ada",
        isVerified: true,
        lastName: "Lovelace",
        stakeholderId: FIXTURE_STAKEHOLDER_ID,
        tenantId: FIXTURE_TENANT_ID,
      },
      temporaryLockoutEndUtc: null,
      userId: "auth-user-1",
      ...patch,
    });
    expect(
      toAllocationUsers(
        [
          item({}),
          item({ stakeholder: null, userId: "no-profile" }),
          item({
            stakeholder: {
              avatarUrl: null,
              firstName: "Other",
              isVerified: false,
              lastName: "Tenant",
              stakeholderId: "s-2",
              tenantId: FIXTURE_TENANT_TWO_ID,
            },
          }),
        ],
        FIXTURE_TENANT_ID,
      ),
    ).toEqual([
      {
        email: "ada@example.test",
        name: "Ada Lovelace",
        stakeholderId: FIXTURE_STAKEHOLDER_ID,
        tenantId: FIXTURE_TENANT_ID,
      },
    ]);
  });
});

describe("AllocateScreen", () => {
  const render = (node: ReactNode) => renderToStaticMarkup(node);
  const lookups = {
    plans: readyLookup(plans),
    tenants: readyLookup(fixtureAllocationTenants),
    today: TODAY,
  };
  const allocate = () => Promise.resolve();

  it("renders the tenant picker, plan, interval, dates, reason and summary", () => {
    const markup = render(
      <AllocateScreen {...lookups} onAllocate={allocate} />,
    );
    expect(markup).toMatch(/<h1[^>]*>Allocate a subscription<\/h1>/);
    expect(markup).toContain('aria-label="Allocate to"');
    expect(markup).toContain("data-tenant-lookup");
    expect(markup).toContain(
      '<legend class="sr-only">Matching tenants</legend>',
    );
    expect(markup).toContain("Fixture Tenant Two");
    expect(markup).toContain("Billing interval");
    expect(markup).toContain("Leave empty to start immediately.");
    expect(markup).toContain("Leave empty for one billing interval.");
    expect(markup).toMatch(/<textarea[^>]*maxLength="1000"/);
    expect(markup).not.toContain("data-owner-lookup");
    expect(markup).toContain("None · complimentary, no charge");
    expect(markup).not.toMatch(
      /<button[^>]*data-intent="allocate"[^>]*disabled=""/,
    );
  });

  it("shows automatic renewal permanently off", () => {
    const markup = render(
      <AllocateScreen {...lookups} onAllocate={allocate} />,
    );
    expect(markup).toMatch(
      /<button[^>]*role="switch"[^>]*aria-checked="false"[^>]*disabled=""/,
    );
    expect(markup).toContain("never renew");
  });

  it("shows the user lookup within the chosen tenant for a user allocation", () => {
    const markup = render(
      <AllocateScreen
        {...lookups}
        initialDraft={{
          ...EMPTY_ALLOCATION_DRAFT,
          ownerType: "Stakeholder",
          tenant,
        }}
        onAllocate={allocate}
        users={readyLookup(fixtureAllocationUsers)}
      />,
    );
    expect(markup).toContain("data-owner-lookup");
    expect(markup).toContain('<legend class="sr-only">Matching users</legend>');
    expect(markup).toContain("user1@fixture.test");
    expect(markup).toContain("Selected: Fixture Tenant");
  });

  it("explains a users.read 403 without blocking tenant allocation", () => {
    const markup = render(
      <AllocateScreen
        {...lookups}
        initialDraft={{
          ...EMPTY_ALLOCATION_DRAFT,
          ownerType: "Stakeholder",
          tenant,
        }}
        onAllocate={allocate}
        users={{ state: "forbidden" }}
      />,
    );
    expect(markup).toContain("users.read permission");
    expect(markup).toContain("You can still allocate to the tenant.");
  });

  it("shows the forbidden page when the role cannot allocate", () => {
    const markup = render(
      <AllocateScreen
        {...lookups}
        onAllocate={allocate}
        tenants={{ state: "forbidden" }}
      />,
    );
    expect(markup).toContain("Error 403");
    expect(markup).toContain("subscriptions.allocate");
    expect(markup).not.toContain('data-intent="allocate"');
  });

  it("disables review until plans load, and names failed lookups", () => {
    const markup = render(
      <AllocateScreen
        onAllocate={allocate}
        plans={{ message: "Plans could not be loaded.", state: "error" }}
        tenants={{ message: "Tenants could not be loaded.", state: "error" }}
        today={TODAY}
      />,
    );
    expect(markup).toContain("Plans could not be loaded.");
    expect(markup).toContain("Tenants could not be loaded.");
    expect(markup).toMatch(
      /<button[^>]*data-intent="allocate"[^>]*disabled=""/,
    );
    expect(
      render(
        <AllocateScreen
          {...lookups}
          onAllocate={allocate}
          plans={{ state: "forbidden" }}
        />,
      ),
    ).toContain("Plans need the subscriptions.read permission.");
  });

  it("flags a selected plan that is no longer active", () => {
    const markup = render(
      <AllocateScreen
        {...lookups}
        initialDraft={{ ...tenantDraft, planId: "retired-plan" }}
        onAllocate={allocate}
      />,
    );
    expect(markup).toContain("This plan is no longer available.");
  });

  it("reviews the summary and never claims payment or success", () => {
    const markup = render(
      <AllocationConfirmContent rows={allocationSummary(userDraft, plans)} />,
    );
    expect(markup).toContain("data-allocation-confirm");
    expect(markup).toContain("authenticator app");
    const screen = render(
      <AllocateScreen
        {...lookups}
        initialDraft={userDraft}
        onAllocate={allocate}
      />,
    );
    expect(`${markup}${screen}`).not.toMatch(
      /payment (was )?(successful|received|completed)|paid|receipt issued|allocated successfully/i,
    );
  });
});

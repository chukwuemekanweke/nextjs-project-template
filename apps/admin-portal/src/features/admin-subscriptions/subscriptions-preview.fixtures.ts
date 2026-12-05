import type {
  AdminListState,
  AdminOptionsState,
} from "../admin-billing-shared/billing-model";
import type { AllocationLookup } from "./allocate-screen";
import type {
  AllocationPlan,
  AllocationTenant,
  AllocationUser,
} from "./allocation-model";
import type {
  AdminSubscriptionDetail,
  AdminSubscriptionRow,
} from "./subscriptions-model";

/*
 * PREVIEW ONLY. Deterministic fixtures for the admin subscriptions list,
 * detail and allocation screens, used by tests and QA captures.
 * Production modules must never import this file or fall back to it;
 * `subscriptions-screens.test.tsx` enforces it.
 */

export function fixtureSubscriptionRow(
  index: number,
  overrides: Partial<AdminSubscriptionRow> = {},
): AdminSubscriptionRow {
  const day = String(10 + index).padStart(2, "0");
  return {
    autoRenew: true,
    cancelAtPeriodEnd: false,
    currentPeriodEndUtc: `2026-02-${day}T00:00:00Z`,
    id: `sub-fixture-${index}`,
    lifecycleStatus: "Active",
    nextBillingAtUtc: `2026-02-${day}T00:00:00Z`,
    ownerDisplayName: `Fixture User ${index}`,
    ownerId: `user-fixture-${index}`,
    ownerSecondary: `user${index}@fixture.test`,
    ownerType: "Stakeholder",
    planCode: "FIXTURE_STANDARD",
    planName: "Fixture Standard",
    tenantId: "7d0f1c2b-3a4e-4f5a-8b6c-9d0e1f2a3b4c",
    tenantName: "Fixture Tenant",
    ...overrides,
  };
}

export const fixtureSubscriptionRows: readonly AdminSubscriptionRow[] = [
  fixtureSubscriptionRow(1),
  fixtureSubscriptionRow(2, { cancelAtPeriodEnd: true }),
  fixtureSubscriptionRow(3, {
    lifecycleStatus: "Scheduled",
    ownerDisplayName: "Fixture Tenant Org",
    ownerSecondary: null,
    ownerType: "Tenant",
  }),
  fixtureSubscriptionRow(4, {
    autoRenew: null,
    lifecycleStatus: "Expired",
    nextBillingAtUtc: null,
    tenantName: null,
  }),
  fixtureSubscriptionRow(5, { lifecycleStatus: "Paused" }),
];

export function fixtureSubscriptionList(
  rows: readonly AdminSubscriptionRow[] = fixtureSubscriptionRows,
): AdminListState<AdminSubscriptionRow> {
  return {
    page: 1,
    pageSize: 20,
    rows,
    state: "ready",
    totalItems: rows.length,
    totalPages: 1,
  };
}

export function fixtureSubscriptionDetail(
  overrides: Partial<AdminSubscriptionDetail> = {},
): AdminSubscriptionDetail {
  return {
    ...fixtureSubscriptionRow(1),
    billingInterval: "Monthly",
    currencyCode: "NGN",
    currentPeriodStartUtc: "2026-01-11T00:00:00Z",
    fulfillmentStatus: "Fulfilled",
    lifetimePaid: { amount: 4_500_000, currencyCode: "NGN", paymentCount: 3 },
    payments: [
      {
        amount: 1_500_000,
        createdAtUtc: "2026-01-11T06:00:00Z",
        currencyCode: "NGN",
        id: "p-3",
        kind: "Renewal",
        merchantReference: "FIX-SUB-0003",
        paymentStatus: "Succeeded",
      },
      {
        amount: 1_500_000,
        createdAtUtc: "2025-12-11T06:00:00Z",
        currencyCode: "NGN",
        id: "p-2",
        kind: "Renewal",
        merchantReference: "FIX-SUB-0002",
        paymentStatus: "Failed",
      },
    ],
    planPrice: 1_500_000,
    savedPaymentMethod: null,
    source: { kind: "purchase", providerName: "Fixture Provider" },
    startedAtUtc: "2025-11-11T00:00:00Z",
    statusHistory: [
      {
        atUtc: "2026-01-11T06:00:00Z",
        id: "s-2",
        label: "Renewed",
        source: "System",
      },
      {
        atUtc: "2025-11-11T00:00:00Z",
        id: "s-1",
        label: "Activated after payment",
        source: "Provider webhook",
      },
    ],
    ...overrides,
  };
}

const ready = (
  options: readonly { label: string; value: string }[],
): AdminOptionsState => ({ options, state: "ready" });

export const fixturePlanOptions = ready([
  { label: "Fixture Standard", value: "plan-standard" },
  { label: "Fixture Premium", value: "plan-premium" },
]);

/* Allocation lookups (GUIDs, as the BFF requires). */

export const FIXTURE_TENANT_ID = "7d0f1c2b-3a4e-4f5a-8b6c-9d0e1f2a3b4c";
export const FIXTURE_TENANT_TWO_ID = "8e1f2d3c-4b5f-4a6b-9c7d-0e1f2a3b4c5d";
export const FIXTURE_STAKEHOLDER_ID = "3c2b1a0f-9e8d-4c7b-a6f5-e4d3c2b1a0f9";
export const FIXTURE_PLAN_STANDARD_ID = "6a1f1b8e-6c1d-4f5e-9a1b-2c3d4e5f6a7b";
export const FIXTURE_PLAN_PREMIUM_ID = "9b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e";

export const fixtureAllocationTenants: readonly AllocationTenant[] = [
  { id: FIXTURE_TENANT_ID, name: "Fixture Tenant" },
  { id: FIXTURE_TENANT_TWO_ID, name: "Fixture Tenant Two" },
];
export const fixtureAllocationUsers: readonly AllocationUser[] = [
  {
    email: "user1@fixture.test",
    name: "Fixture User 1",
    stakeholderId: FIXTURE_STAKEHOLDER_ID,
    tenantId: FIXTURE_TENANT_ID,
  },
];
export const fixtureAllocationPlans: readonly AllocationPlan[] = [
  {
    id: FIXTURE_PLAN_STANDARD_ID,
    intervals: ["Monthly"],
    name: "Fixture Standard",
  },
  {
    id: FIXTURE_PLAN_PREMIUM_ID,
    intervals: ["Monthly", "Yearly"],
    name: "Fixture Premium",
  },
];

export const readyLookup = <T>(items: readonly T[]): AllocationLookup<T> => ({
  items,
  state: "ready",
});

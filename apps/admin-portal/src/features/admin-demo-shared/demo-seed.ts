/*
 * Shared synthetic records for admin sample data. Related demo screens
 * (subscriptions, plans, invoices, allocation, analytics, providers) draw
 * from these so a sample subscription names a sample plan, an invoice names
 * a sample customer, and provider breakdowns name sample providers. All
 * people and organisations are fictional; emails use reserved domains
 * (`example.com`, `example.test`); every id starts with `demo-` so it can
 * never be mistaken for, or sent as, a backend identifier.
 */

export const DEMO_CURRENCY = "NGN";

export type DemoTenant = Readonly<{ id: string; name: string }>;

export const demoTenants: readonly DemoTenant[] = [
  { id: "demo-tenant-example-holdings", name: "Example Holdings" },
  { id: "demo-tenant-sample-logistics", name: "Sample Logistics" },
  { id: "demo-tenant-demo-clinics", name: "Demo Clinics" },
  { id: "demo-tenant-test-academy", name: "Test Academy" },
];

export type DemoUser = Readonly<{
  id: string;
  displayName: string;
  email: string;
  tenantId: string;
}>;

const userNames = [
  ["Ada", "Sample"],
  ["Bayo", "Example"],
  ["Chioma", "Demo"],
  ["Dami", "Testwell"],
  ["Efe", "Sample"],
  ["Femi", "Example"],
  ["Grace", "Demo"],
  ["Hauwa", "Testwell"],
  ["Ike", "Sample"],
  ["Jide", "Example"],
  ["Kemi", "Demo"],
  ["Lola", "Testwell"],
] as const;

export const demoUsers: readonly DemoUser[] = userNames.map(
  ([first, last], index) => {
    const number = String(index + 1).padStart(3, "0");
    return {
      displayName: `${first} ${last}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@${index % 2 === 0 ? "example.com" : "example.test"}`,
      id: `demo-user-${number}`,
      tenantId: demoTenants[index % demoTenants.length]!.id,
    };
  },
);

export type DemoPlan = Readonly<{
  id: string;
  code: string;
  name: string;
  description: string;
  /** Minor units of `DEMO_CURRENCY`. */
  monthlyPrice: number;
  yearlyPrice: number;
  features: readonly string[];
  isActive: boolean;
  /** Active subscriptions at the end of the demo window. */
  activeSubscribers: number;
}>;

export const demoPlans: readonly DemoPlan[] = [
  {
    activeSubscribers: 512,
    code: "BASIC",
    description: "Core features for individuals getting started.",
    features: ["1 workspace", "Email support", "Standard reports"],
    id: "demo-plan-basic",
    isActive: true,
    monthlyPrice: 500_000,
    name: "Basic",
    yearlyPrice: 5_000_000,
  },
  {
    activeSubscribers: 498,
    code: "STANDARD",
    description: "For growing teams that need more capacity.",
    features: ["5 workspaces", "Priority email support", "Advanced reports"],
    id: "demo-plan-standard",
    isActive: true,
    monthlyPrice: 1_500_000,
    name: "Standard",
    yearlyPrice: 15_000_000,
  },
  {
    activeSubscribers: 194,
    code: "PREMIUM",
    description: "Everything, with dedicated support.",
    features: [
      "Unlimited workspaces",
      "Dedicated support",
      "Custom reports",
      "Audit exports",
    ],
    id: "demo-plan-premium",
    isActive: true,
    monthlyPrice: 4_500_000,
    name: "Premium",
    yearlyPrice: 45_000_000,
  },
  {
    activeSubscribers: 37,
    code: "LEGACY_STARTER",
    description: "Retired plan kept for existing subscribers.",
    features: ["1 workspace"],
    id: "demo-plan-legacy-starter",
    isActive: false,
    monthlyPrice: 300_000,
    name: "Legacy Starter",
    yearlyPrice: 3_000_000,
  },
];

export type DemoProvider = Readonly<{
  id: string;
  name: string;
  category: "payment" | "service";
  description: string;
  capabilities: readonly string[];
  /** Share of sample payment volume (payment providers only). */
  share?: number;
  /** Sample success rate, 0–1 (payment providers only). */
  successRate?: number;
}>;

export const demoProviders: readonly DemoProvider[] = [
  {
    capabilities: ["Hosted checkout", "Cards", "Bank transfer"],
    category: "payment",
    description: "Fictional card and transfer gateway",
    id: "demo-provider-demopay",
    name: "DemoPay",
    share: 0.58,
    successRate: 0.962,
  },
  {
    capabilities: ["Cards", "USSD"],
    category: "payment",
    description: "Fictional card gateway",
    id: "demo-provider-sample-gateway",
    name: "Sample Gateway",
    share: 0.31,
    successRate: 0.941,
  },
  {
    capabilities: ["Bank transfer"],
    category: "payment",
    description: "Fictional bank-transfer rail",
    id: "demo-provider-example-transfer",
    name: "Example Transfer",
    share: 0.11,
    successRate: 0.918,
  },
  {
    capabilities: ["Transactional email"],
    category: "service",
    description: "Fictional email delivery service",
    id: "demo-provider-demo-mail",
    name: "Demo Mail",
  },
  {
    capabilities: ["SMS one-time codes"],
    category: "service",
    description: "Fictional SMS delivery service",
    id: "demo-provider-sample-sms",
    name: "Sample SMS",
  },
  {
    capabilities: ["Identity verification", "Document checks"],
    category: "service",
    description: "Fictional identity verification service",
    id: "demo-provider-example-identity",
    name: "Example Identity",
  },
];

export const demoPaymentProviders = demoProviders.filter(
  (provider) => provider.category === "payment",
);

export function demoTenantName(tenantId: string): string | null {
  return demoTenants.find((tenant) => tenant.id === tenantId)?.name ?? null;
}

export function findDemoPlan(planId: string): DemoPlan | undefined {
  return demoPlans.find((plan) => plan.id === planId);
}

export function findDemoUser(userId: string): DemoUser | undefined {
  return demoUsers.find((user) => user.id === userId);
}

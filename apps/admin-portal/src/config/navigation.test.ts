import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveActiveNavHref } from "@template/dashboard-ui";
import { describe, expect, it } from "vitest";
import {
  adminBreadcrumbs,
  adminNavigation,
  visibleAdminNavigation,
} from "./navigation";
import { adminNavigationIcons } from "./navigation-icons";

const items = adminNavigation.flatMap((group) => group.items);

function hasPage(href: string) {
  const route = href === "/" ? "" : href;
  return existsSync(
    fileURLToPath(new URL(`../app${route}/page.tsx`, import.meta.url)),
  );
}

/** Reference sidebar (design ad9386e, `4-admin-portal/AdminDashboard`). */
const canonical = [
  [undefined, "Dashboard", "/"],
  ["Analytics", "Registrations", "/analytics/registrations"],
  ["Analytics", "Active users", "/analytics/active-users"],
  ["Analytics", "Payment analytics", "/analytics/payments"],
  ["Analytics", "Subscription analytics", "/analytics/subscriptions"],
  ["Operations", "Users", "/users"],
  ["Operations", "Roles & permissions", "/roles"],
  ["Operations", "KYC monitoring", "/kyc"],
  ["Operations", "Payments", "/payments"],
  ["Operations", "Invoices", "/invoices"],
  ["Operations", "Subscriptions", "/subscriptions"],
  ["Operations", "Plans", "/plans"],
  ["Platform", "Providers", "/providers"],
  ["Platform", "Reference data", "/reference-data"],
  ["Platform", "Audit history", "/audit"],
  ["Platform", "System health", "/system-health"],
] as const;

describe("admin navigation", () => {
  it("lists the 16 canonical destinations in reference order and groups", () => {
    const flattened = adminNavigation.flatMap((group) =>
      group.items.map((item) => [group.label, item.label, item.href]),
    );
    expect(flattened).toEqual(canonical.map((entry) => [...entry]));
    expect(adminNavigation.map((group) => group.label)).toEqual([
      undefined,
      "Analytics",
      "Operations",
      "Platform",
    ]);
  });

  it("links only to implemented routes: every item has a page", () => {
    expect(items).toHaveLength(16);
    for (const { href } of items) {
      expect(hasPage(href), href).toBe(true);
    }
  });

  it("uses unique destinations so exactly one item can be active", () => {
    const hrefs = items.map(({ href }) => href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("gives every item its own icon", () => {
    for (const { href } of items) {
      expect(adminNavigationIcons[href], href).toBeDefined();
    }
    expect(Object.keys(adminNavigationIcons).sort()).toEqual(
      items.map(({ href }) => href).sort(),
    );
  });

  it("keeps the live routes at their established destinations", () => {
    for (const href of [
      "/analytics/registrations",
      "/analytics/active-users",
      "/users",
      "/kyc",
      "/payments",
    ]) {
      expect(items.map((item) => item.href)).toContain(href);
    }
  });

  it.each([
    ["/payments/payment-1", "/payments"],
    ["/users/11111111-1111-1111-1111-111111111111", "/users"],
    ["/kyc/verification-1", "/kyc"],
    ["/roles/demo-role-support", "/roles"],
    ["/roles/new", "/roles"],
    ["/invoices/01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f", "/invoices"],
    ["/invoices/01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f/receipt", "/invoices"],
    ["/subscriptions/demo-subscription-001", "/subscriptions"],
    ["/subscriptions/allocate", "/subscriptions"],
    ["/analytics/payments", "/analytics/payments"],
  ])("activates the parent item on %s", (pathname, parent) => {
    expect(
      resolveActiveNavHref(
        items.map((item) => item.href),
        pathname,
      ),
    ).toBe(parent);
  });
});

/** Backend `ApplicationPermissions.All` (BackendProjectTemplate). */
const BACKEND_PERMISSIONS = new Set([
  "users.read",
  "users.manage",
  "users.analytics.read",
  "kyc.read",
  "kyc.manage",
  "payments.read",
  "payments.manage",
  "payments.analytics.read",
  "subscriptions.read",
  "subscriptions.analytics.read",
  "subscriptions.manage",
  "subscriptions.allocate",
  "subscriptions.plans.manage",
  "financial-documents.read",
  "tenants.read",
  "providers.manage",
  "audit.read",
  "audit.export",
]);

describe("permission-aware navigation", () => {
  const hrefs = (groups: ReturnType<typeof visibleAdminNavigation>) =>
    groups.flatMap((group) => group.items.map((item) => item.href));

  it("names only permissions from the backend catalogue", () => {
    for (const item of items) {
      if (item.permission) {
        expect(BACKEND_PERMISSIONS, item.href).toContain(item.permission);
      }
    }
  });

  it("gates exactly the pages whose primary read is live", () => {
    expect(
      Object.fromEntries(
        items
          .filter((item) => item.permission)
          .map((item) => [item.href, item.permission]),
      ),
    ).toEqual({
      "/analytics/active-users": "users.analytics.read",
      "/analytics/payments": "payments.analytics.read",
      "/analytics/registrations": "users.analytics.read",
      "/analytics/subscriptions": "subscriptions.analytics.read",
      "/audit": "audit.read",
      "/invoices": "financial-documents.read",
      "/kyc": "kyc.read",
      "/payments": "payments.read",
      "/providers": "payments.read",
      "/plans": "subscriptions.read",
      "/subscriptions": "subscriptions.read",
      "/users": "users.read",
    });
  });

  it("requires a known payment reader grant before showing Providers", () => {
    expect(hrefs(visibleAdminNavigation(undefined))).not.toContain(
      "/providers",
    );
    expect(hrefs(visibleAdminNavigation(["payments.manage"]))).not.toContain(
      "/providers",
    );
    expect(hrefs(visibleAdminNavigation(["payments.read"]))).toContain(
      "/providers",
    );
  });

  it("shows everything to a caller holding the whole catalogue (Administrator)", () => {
    expect(hrefs(visibleAdminNavigation([...BACKEND_PERMISSIONS]))).toEqual(
      items.map((item) => item.href),
    );
  });

  it("hides ungranted destinations and keeps their ungated neighbours", () => {
    // ComplianceOfficer as the backend reports it.
    const visible = hrefs(
      visibleAdminNavigation(["kyc.manage", "kyc.read", "users.read"]),
    );
    expect(visible).toContain("/kyc");
    expect(visible).toContain("/users");
    expect(visible).toContain("/roles");
    expect(visible).not.toContain("/payments");
    expect(visible).not.toContain("/audit");
    expect(visible).not.toContain("/analytics/payments");
  });

  it("shows invoices only to callers granted financial-documents.read", () => {
    // SupportAgent and FinanceOfficer as the backend reports them.
    const support = hrefs(
      visibleAdminNavigation([
        "financial-documents.read",
        "subscriptions.read",
        "users.read",
      ]),
    );
    expect(support).toContain("/invoices");
    // ComplianceOfficer holds no financial-documents.read by default.
    expect(
      hrefs(visibleAdminNavigation(["kyc.manage", "kyc.read", "users.read"])),
    ).not.toContain("/invoices");
    // Unknown permissions never narrow the navigation.
    expect(hrefs(visibleAdminNavigation(undefined))).toContain("/invoices");
  });

  it("drops a group left without destinations", () => {
    const groups = visibleAdminNavigation(
      [],
      [
        { items: [{ href: "/", label: "Dashboard" }] },
        {
          items: [{ href: "/audit", label: "Audit", permission: "audit.read" }],
          label: "Platform",
        },
      ],
    );
    expect(groups).toEqual([{ items: [{ href: "/", label: "Dashboard" }] }]);
  });
});

describe("adminBreadcrumbs", () => {
  it("names the account security page on its own", () => {
    expect(adminBreadcrumbs("/security")).toEqual([
      { label: "Account security" },
    ]);
  });

  it("gives every navigation item its group and label", () => {
    for (const [group, label, href] of canonical) {
      expect(adminBreadcrumbs(href), href).toEqual(
        group ? [{ label: group }, { label }] : [{ label }],
      );
    }
  });

  it("labels the existing live detail routes as before", () => {
    expect(
      adminBreadcrumbs("/users/11111111-1111-1111-1111-111111111111"),
    ).toEqual([
      { label: "Operations" },
      { href: "/users", label: "Users" },
      { label: "User details" },
    ]);
    expect(adminBreadcrumbs("/kyc/verification-1")).toEqual([
      { label: "Operations" },
      { href: "/kyc", label: "KYC monitoring" },
      { label: "Verification details" },
    ]);
    expect(adminBreadcrumbs("/payments/payment-1")).toEqual([
      { label: "Operations" },
      { href: "/payments", label: "Payments" },
      { label: "Payment details" },
    ]);
  });

  it.each([
    [
      "/roles/demo-role-support",
      "/roles",
      "Roles & permissions",
      "Role details",
    ],
    ["/roles/new", "/roles", "Roles & permissions", "New role"],
    [
      "/invoices/01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f",
      "/invoices",
      "Invoices",
      "Invoice details",
    ],
    [
      "/invoices/01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f/receipt",
      "/invoices",
      "Invoices",
      "Receipt",
    ],
    [
      "/subscriptions/demo-subscription-001",
      "/subscriptions",
      "Subscriptions",
      "Subscription details",
    ],
    [
      "/subscriptions/allocate",
      "/subscriptions",
      "Subscriptions",
      "Allocate subscription",
    ],
  ])("labels %s under its linked parent", (pathname, href, parent, page) => {
    expect(adminBreadcrumbs(pathname)).toEqual([
      { label: "Operations" },
      { href, label: parent },
      { label: page },
    ]);
  });

  it("has no trail for unknown routes", () => {
    expect(adminBreadcrumbs("/unknown")).toEqual([]);
  });
});

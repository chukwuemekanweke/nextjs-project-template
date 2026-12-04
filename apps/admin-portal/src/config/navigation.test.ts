import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveActiveNavHref } from "@template/dashboard-ui";
import { describe, expect, it } from "vitest";
import { adminBreadcrumbs, adminNavigation } from "./navigation";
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
    ["/invoices/demo-invoice-0001", "/invoices"],
    ["/invoices/demo-invoice-0001/receipt", "/invoices"],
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
    ["/invoices/demo-invoice-0001", "/invoices", "Invoices", "Invoice details"],
    ["/invoices/demo-invoice-0001/receipt", "/invoices", "Invoices", "Receipt"],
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

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { adminBreadcrumbs, adminNavigation } from "./navigation";

const items = adminNavigation.flatMap((group) => group.items);

function hasPage(href: string) {
  const route = href === "/" ? "" : href;
  return existsSync(
    fileURLToPath(new URL(`../app${route}/page.tsx`, import.meta.url)),
  );
}

describe("admin navigation", () => {
  it("starts with the dashboard at the portal root", () => {
    expect(items[0]).toEqual({ label: "Dashboard", href: "/" });
  });

  it("links only to implemented routes (DR-071)", () => {
    expect(items.length).toBeGreaterThan(0);
    for (const { href } of items) {
      expect(hasPage(href), href).toBe(true);
    }
  });

  it("publishes users, KYC, and payments but not unsupported screens", () => {
    const labels = items.map(({ label }) => label);
    expect(labels).toContain("KYC monitoring");
    expect(labels).toContain("Users");
    expect(labels).toContain("Payments");
    for (const label of ["Invoices", "Audit history"]) {
      expect(labels).not.toContain(label);
    }
  });

  it("publishes registration analytics under Analytics", () => {
    expect(items).toContainEqual({
      href: "/analytics/registrations",
      label: "Registrations",
    });
    expect(items).toContainEqual({
      href: "/analytics/active-users",
      label: "Active users",
    });
  });

  it("uses unique destinations so exactly one item can be active", () => {
    const hrefs = items.map(({ href }) => href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe("adminBreadcrumbs", () => {
  it("labels registration analytics", () => {
    expect(adminBreadcrumbs("/analytics/registrations")).toEqual([
      { label: "Analytics" },
      { label: "Registrations" },
    ]);
    expect(adminBreadcrumbs("/analytics/active-users")).toEqual([
      { label: "Analytics" },
      { label: "Active users" },
    ]);
  });

  it("labels dashboard, users, KYC, payments, and detail routes", () => {
    expect(adminBreadcrumbs("/")).toEqual([{ label: "Dashboard" }]);
    expect(adminBreadcrumbs("/users")).toEqual([
      { label: "Operations" },
      { label: "Users" },
    ]);
    expect(
      adminBreadcrumbs("/users/11111111-1111-1111-1111-111111111111"),
    ).toEqual([
      { label: "Operations" },
      { href: "/users", label: "Users" },
      { label: "User details" },
    ]);
    expect(adminBreadcrumbs("/kyc")).toEqual([
      { label: "Operations" },
      { label: "KYC monitoring" },
    ]);
    expect(adminBreadcrumbs("/kyc/verification-1")).toEqual([
      { label: "Operations" },
      { href: "/kyc", label: "KYC monitoring" },
      { label: "Verification details" },
    ]);
    expect(adminBreadcrumbs("/payments")).toEqual([
      { label: "Operations" },
      { label: "Payments" },
    ]);
    expect(adminBreadcrumbs("/payments/payment-1")).toEqual([
      { label: "Operations" },
      { href: "/payments", label: "Payments" },
      { label: "Payment details" },
    ]);
  });
});

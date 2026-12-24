import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";

vi.mock("next/navigation", () => ({
  usePathname: () => "/invoices/01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f",
}));
vi.mock("@template/api-react/query-client", () => ({
  useApiQueryClient: () => ({
    cancelQueries: vi.fn(),
    clear: vi.fn(),
    invalidateQueries: vi.fn(),
  }),
}));
vi.mock("@template/api-react/authentication", () => ({
  invalidateCurrentPermissions: vi.fn(),
  useCurrentPermissions: () => ({
    data: {
      isAdminPortalEligible: true,
      permissions: destinations.flatMap(({ permission }) =>
        permission ? [permission] : [],
      ),
      roles: [],
    },
    error: null,
    isFetching: false,
    refetch: vi.fn(),
    status: "success",
  }),
}));
vi.mock("@/config/env", () => ({
  branding: { portals: { admin: "Admin Portal" }, productName: "Template" },
}));

import { adminNavigation } from "@/config/navigation";
import { AdminLayoutShell } from "./admin-layout-shell";

const destinations = adminNavigation.flatMap((group) => group.items);

afterEach(async () => {
  await page.viewport(1440, 900);
});

describe("AdminLayoutShell on a phone", () => {
  it("offers the same 16 destinations in the mobile drawer", async () => {
    await page.viewport(390, 844);
    const screen = await render(
      <AdminLayoutShell>
        <p>Page body</p>
      </AdminLayoutShell>,
    );
    await screen.getByRole("button", { name: /menu/i }).first().click();
    const drawer = screen.getByRole("dialog");
    await expect.element(drawer).toBeVisible();

    expect(destinations).toHaveLength(16);
    for (const item of destinations) {
      await expect
        .element(drawer.getByRole("link", { exact: true, name: item.label }))
        .toHaveAttribute("href", item.href);
    }
    await expect
      .element(drawer.getByRole("link", { exact: true, name: "Invoices" }))
      .toHaveAttribute("aria-current", "page");
  });
});

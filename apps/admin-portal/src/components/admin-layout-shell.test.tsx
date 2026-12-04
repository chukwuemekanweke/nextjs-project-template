import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("@template/api-react/query-client", () => ({
  useApiQueryClient: () => ({ cancelQueries: vi.fn(), clear: vi.fn() }),
}));
vi.mock("@/config/env", () => ({
  branding: { portals: { admin: "Admin Portal" }, productName: "Template" },
}));

import { adminAccountNavigation, adminNavigation } from "@/config/navigation";
import { AdminLayoutShell } from "./admin-layout-shell";

const render = () =>
  renderToStaticMarkup(
    createElement(
      AdminLayoutShell,
      null,
      createElement("p", null, "Page body"),
    ),
  );

beforeEach(() => {
  state.pathname = "/";
});

describe("AdminLayoutShell", () => {
  it("leaves the sign-in page outside the dashboard shell", () => {
    state.pathname = "/sign-in";
    expect(render()).toBe("<p>Page body</p>");
  });

  it("links to every canonical admin destination and nothing else", () => {
    const markup = render();
    const hrefs = [...markup.matchAll(/<a[^>]*href="([^"]+)"/g)].map(
      (match) => match[1],
    );

    expect(new Set(hrefs)).toEqual(
      new Set([
        "#main-content",
        ...adminNavigation.flatMap((group) =>
          group.items.map((item) => item.href),
        ),
        ...adminAccountNavigation.map((item) => item.href),
      ]),
    );
    expect(markup).not.toContain("Workspace settings");
    expect(markup).not.toContain("Review audit events");
  });

  it("marks the dashboard as current only on the root", () => {
    expect(render()).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/"/);
    state.pathname = "/unknown";
    expect(render()).not.toContain('aria-current="page"');
  });

  it("brands the portal and shows the admitted role, not a person", () => {
    const markup = render();

    expect(markup).toContain(">Admin</span>");
    expect(markup).toContain(">Administrator<");
    expect(markup).toContain("Privileged session");
    expect(markup).not.toContain("Signed-in administrator");
    expect(markup).toContain("Sign out");
  });

  it("keeps identity in the sidebar foot, not a top-bar account menu", () => {
    const markup = render();
    expect(markup).not.toContain("Account menu for");
    const header = markup.slice(
      markup.indexOf("<header"),
      markup.indexOf("</header>"),
    );
    expect(header).not.toContain("Administrator");
  });

  it("gives every navigation item its own feature icon", () => {
    const markup = render();
    const nav = markup.slice(
      markup.indexOf('<nav aria-label="Admin navigation"'),
      markup.indexOf("</nav>"),
    );
    const icons = [
      ...nav.matchAll(/href="([^"]+)"><svg[^>]*data-icon="(\w+)"/g),
    ].map((match) => [match[1], match[2]] as const);
    const byHref = new Map(icons);
    expect(byHref.size).toBe(16);
    expect(byHref.get("/analytics/active-users")).toBe("ActivityIcon");
    expect(byHref.get("/kyc")).toBe("IdCardIcon");
    expect(byHref.get("/analytics/payments")).toBe("BarChartIcon");
    expect(byHref.get("/invoices")).toBe("ReceiptIcon");
    expect(byHref.get("/system-health")).toBe("ServerIcon");
    expect(new Set(byHref.values()).size).toBe(byHref.size);
  });

  it("marks the parent item current on child routes", () => {
    for (const [pathname, parent] of [
      ["/invoices/demo-invoice-0001/receipt", "/invoices"],
      ["/subscriptions/allocate", "/subscriptions"],
      ["/roles/new", "/roles"],
      ["/analytics/payments", "/analytics/payments"],
      ["/payments/11111111-1111-1111-1111-111111111111", "/payments"],
    ] as const) {
      state.pathname = pathname;
      const current = [
        ...render().matchAll(/<a[^>]*aria-current="page"[^>]*href="([^"]+)"/g),
      ].map((match) => match[1]);
      expect(current, pathname).toEqual([parent]);
    }
  });

  it("shows the parent trail above the page on phones", () => {
    state.pathname = "/analytics/active-users";
    expect(render()).toMatch(/data-mobile-trail="">Analytics</);
    state.pathname = "/";
    expect(render()).not.toContain("data-mobile-trail");
  });

  it("has no phone tab bar (admin reference uses the drawer only)", () => {
    expect(render()).not.toContain('aria-label="Primary"');
  });
});

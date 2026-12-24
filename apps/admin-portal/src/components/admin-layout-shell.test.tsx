import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Permissions = {
  isAdminPortalEligible: boolean;
  permissions: string[];
  roles: string[];
};
type PermissionsRead = {
  data?: Permissions;
  error: unknown;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
  status: "pending" | "error" | "success";
};

const state = vi.hoisted(() => ({
  logout: vi.fn(),
  pathname: "/",
  permissions: undefined as unknown as PermissionsRead,
  permissionReads: 0,
  permissionsEnabled: [] as boolean[],
  terminating: false,
}));

vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("@template/api-react/query-client", () => ({
  useApiQueryClient: () => ({
    cancelQueries: vi.fn(),
    clear: vi.fn(),
    invalidateQueries: vi.fn(),
  }),
}));
vi.mock("@template/api-react/authentication", () => ({
  invalidateCurrentPermissions: vi.fn(),
  useCurrentPermissions: ({ enabled = true }: { enabled?: boolean } = {}) => {
    state.permissionReads += 1;
    state.permissionsEnabled.push(enabled);
    return state.permissions;
  },
}));
vi.mock("@/lib/logout", () => ({
  isPortalSessionTerminating: () => state.terminating,
  registerPrivateData: () => () => undefined,
  subscribePortalSessionTermination: () => () => undefined,
}));
vi.mock("@/lib/session-fetch", () => ({
  onSessionRefreshed: () => () => undefined,
  terminatePortalSession: state.logout,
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

const read = (overrides: Partial<PermissionsRead> = {}): PermissionsRead => ({
  error: null,
  isFetching: false,
  refetch: vi.fn(),
  status: "pending",
  ...overrides,
});

beforeEach(() => {
  state.logout.mockReset();
  state.pathname = "/";
  state.permissions = read({ status: "error", error: new Error("offline") });
  state.permissionReads = 0;
  state.permissionsEnabled = [];
  state.terminating = false;
});

const navHrefs = (markup: string) => {
  const nav = markup.slice(
    markup.indexOf('<nav aria-label="Admin navigation"'),
    markup.indexOf("</nav>"),
  );
  return [...nav.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
};

const granted = (roles: string[], permissions: string[]) =>
  read({
    data: { isAdminPortalEligible: true, permissions, roles },
    status: "success",
  });

const allPermissions = adminNavigation.flatMap(({ items }) =>
  items.flatMap(({ permission }) => (permission ? [permission] : [])),
);

describe("AdminLayoutShell", () => {
  it("leaves the sign-in page outside the dashboard shell", () => {
    state.pathname = "/sign-in";
    expect(render()).toBe("<p>Page body</p>");
    expect(state.permissionReads).toBe(0);
  });

  it("reads the caller's permissions once for the whole shell", () => {
    render();
    expect(state.permissionReads).toBe(1);
  });

  it("hides destinations the caller's effective permissions do not cover", () => {
    // A SupportAgent as the backend reports it: users.read, subscriptions.read.
    state.permissions = granted(
      ["SupportAgent"],
      ["subscriptions.read", "users.read"],
    );
    const hrefs = navHrefs(render());

    expect(hrefs).toEqual(
      expect.arrayContaining(["/", "/users", "/subscriptions", "/plans"]),
    );
    for (const hidden of [
      "/analytics/registrations",
      "/analytics/payments",
      "/kyc",
      "/payments",
      "/providers",
      "/audit",
    ]) {
      expect(hrefs).not.toContain(hidden);
    }
    // Pages without a live backend read are not narrowed.
    expect(hrefs).toContain("/roles");
  });

  it("offers a retry and hides Providers when the first permission read fails", () => {
    const markup = render();
    expect(navHrefs(markup)).toHaveLength(15);
    expect(navHrefs(markup)).not.toContain("/providers");
    expect(markup).toContain('data-admin-access-notice="unavailable"');
    expect(markup).toContain("Navigation may be out of date");
    expect(markup).toContain(">Retry<");
    expect(markup).toContain("Page body");
  });

  it("shows only unrestricted destinations while the first read loads", () => {
    state.permissions = read();
    const markup = render();
    const hrefs = navHrefs(markup);

    expect(hrefs).toEqual(expect.arrayContaining(["/", "/roles"]));
    for (const restricted of [
      "/users",
      "/kyc",
      "/payments",
      "/invoices",
      "/providers",
      "/audit",
    ]) {
      expect(hrefs).not.toContain(restricted);
    }
    expect(markup).toContain("Loading your navigation");
    expect(markup).not.toContain("data-admin-access-notice");
  });

  it("keeps the last snapshot, with a note, when a background recheck fails", () => {
    state.permissions = read({
      data: {
        isAdminPortalEligible: true,
        permissions: ["users.read"],
        roles: ["SupportAgent"],
      },
      error: new Error("offline"),
      status: "error",
    });
    const markup = render();
    const hrefs = navHrefs(markup);

    expect(hrefs).toContain("/users");
    expect(hrefs).not.toContain("/audit");
    expect(markup).toContain('data-admin-access-notice="stale"');
    expect(markup).toContain(">Support agent<");
  });

  it("admits an eligible administrator with no permissions, with only unrestricted destinations", () => {
    state.permissions = granted(["SupportAgent"], []);
    const markup = render();
    const hrefs = navHrefs(markup);
    expect(hrefs).toContain("/");
    expect(hrefs).not.toContain("/users");
    expect(hrefs).not.toContain("/audit");
    expect(markup).toContain("Page body");
    expect(state.logout).not.toHaveBeenCalled();
  });

  it("renders nothing privileged for an account no longer eligible", () => {
    state.permissions = read({
      data: { isAdminPortalEligible: false, permissions: [], roles: [] },
      status: "success",
    });
    const markup = render();

    expect(markup).toContain("Admin access removed");
    expect(markup).not.toContain("Page body");
    expect(markup).not.toContain('aria-label="Admin navigation"');
    expect(markup).not.toContain("Account security");
  });

  it("links to every canonical admin destination and nothing else", () => {
    state.permissions = granted([], allPermissions);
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

  it("brands the portal and shows the backend-reported role, not a person", () => {
    let markup = render();

    expect(markup).toContain(">Admin</span>");
    expect(markup).toContain(">Admin account<");
    expect(markup).not.toContain(">Administrator<");
    expect(markup).toContain("Privileged session");

    state.permissions = granted(
      ["ComplianceOfficer", "FinanceOfficer"],
      ["kyc.read"],
    );
    markup = render();
    expect(markup).toContain(">Compliance officer, Finance officer<");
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
    expect(header).not.toContain("Admin account");
  });

  it("gives every navigation item its own feature icon", () => {
    state.permissions = granted([], allPermissions);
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
      ["/invoices/01938a52-6f1e-7c2a-9d4b-1a2b3c4d5e6f/receipt", "/invoices"],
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

  it("renders nothing privileged and stops reading permissions while the session terminates", () => {
    state.permissions = granted(["Administrator"], ["users.read"]);
    state.terminating = true;

    const markup = render();

    expect(markup).toContain("Signing you out…");
    expect(markup).not.toContain("Page body");
    expect(markup).not.toContain('aria-label="Admin navigation"');
    expect(state.permissionsEnabled).toEqual([false]);
  });

  it("keeps the permissions read enabled for an active session", () => {
    state.permissions = granted(["Administrator"], ["users.read"]);

    render();

    expect(state.permissionsEnabled).toEqual([true]);
  });
});

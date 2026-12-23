import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * Cross-feature data-source boundaries for the Admin Portal. Page
 * publication and API integration are independent: every canonical page is
 * published, and a page whose API integration is pending renders sample
 * data from a dedicated demo composition, with the integration indicator.
 * These tests keep that separation honest:
 *
 * - every intended route exists, with the integration status recorded here;
 * - demo routes reach features only through `*-demo` compositions, which
 *   render a `DemoDataScope`, show the indicator and (when sensitive) a
 *   visible disclosure;
 * - demo modules call no API client, hook, BFF route or `fetch`, and never
 *   link sample ids into live detail routes;
 * - live routes and live modules never import demo data (no fallback);
 * - preview fixtures stay test-only;
 * - every page stays behind the proxy's admin admission.
 */

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/config/env", () => ({
  branding: { portals: { admin: "Admin Portal" }, productName: "Template" },
}));

const src = fileURLToPath(new URL("../", import.meta.url));
const app = join(src, "app");

type Status = "live" | "partial" | "demo";
type RouteRecord = Readonly<{
  /** App Router path, as written under `src/app`. */
  route: string;
  status: Status;
  /** Visible sample-data disclosure required (financial, security, operational). */
  sensitive?: boolean;
  /** Sample params for a dynamic route. */
  params?: Readonly<Record<string, string>>;
}>;

/** Every Admin Portal page and its integration status. */
const inventory: readonly RouteRecord[] = [
  { route: "/", status: "live" },
  { route: "/analytics/registrations", status: "live" },
  { route: "/analytics/active-users", status: "live" },
  { route: "/analytics/payments", status: "live" },
  { route: "/analytics/subscriptions", status: "live" },
  { route: "/users", status: "live" },
  { route: "/users/[userId]", status: "live" },
  { route: "/roles", sensitive: true, status: "demo" },
  {
    params: { roleId: "demo-role-support" },
    route: "/roles/[roleId]",
    sensitive: true,
    status: "demo",
  },
  { route: "/roles/new", sensitive: true, status: "demo" },
  { route: "/kyc", status: "live" },
  { route: "/kyc/[verificationId]", status: "live" },
  { route: "/payments", status: "live" },
  { route: "/payments/[paymentId]", status: "live" },
  { route: "/invoices", status: "live" },
  { route: "/invoices/[invoiceId]", status: "live" },
  { route: "/invoices/[invoiceId]/receipt", status: "live" },
  { route: "/subscriptions", status: "live" },
  { route: "/subscriptions/[subscriptionId]", status: "live" },
  { route: "/subscriptions/allocate", status: "live" },
  { route: "/plans", status: "live" },
  { route: "/providers", status: "live" },
  { route: "/reference-data", status: "live" },
  { route: "/audit", status: "live" },
  { route: "/system-health", sensitive: true, status: "demo" },
  { route: "/security", status: "live" },
  {
    params: { exportId: "019abc00-0000-7000-8000-000000000099" },
    route: "/exports/[exportId]",
    status: "live",
  },
];

/** First render imports a whole route graph; allow for a cold module cache. */
const RENDER_TIMEOUT_MS = 30_000;

const DEMO_LABEL = 'aria-label="API integration pending — sample data"';
const PARTIAL_LABEL = 'aria-label="API integration partially complete"';

const pageFile = (route: string) =>
  join(app, ...route.split("/").filter(Boolean), "page.tsx");

function walk(root: string): string[] {
  return readdirSync(root).flatMap((name) => {
    const path = join(root, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const productionFiles = walk(src).filter(
  (path) =>
    /\.(ts|tsx)$/.test(path) &&
    !/\.test\.|preview\.fixtures\.|qa-capture/.test(path),
);

/** Modules that hold or orchestrate sample data. */
const demoModules = productionFiles.filter(
  (path) =>
    /-demo(-data)?\.tsx?$/.test(path) ||
    path.includes(`${sep}admin-demo-shared${sep}`),
);

/** Live feature modules and server code that must never read sample data. */
const liveModules = productionFiles.filter(
  (path) =>
    !demoModules.includes(path) &&
    (/features[\\/]admin-(audit|exports|users|kyc|invoices|payments|payment-analytics|plans|providers|reference-data|subscriptions|subscription-analytics|registration-analytics|active-user-analytics)[\\/]/.test(
      path,
    ) ||
      path.startsWith(join(app, "api")) ||
      path.startsWith(join(src, "lib")) ||
      path === join(src, "proxy.ts")),
);

function routeOf(file: string): string {
  const parts = relative(app, file).split(sep).slice(0, -1);
  return `/${parts.join("/")}`;
}

async function renderRoute(record: RouteRecord): Promise<string> {
  const pageModule = (await import(
    /* @vite-ignore */ pageFile(record.route)
  )) as {
    default: (props: unknown) => ReactElement | Promise<ReactElement>;
  };
  const element = await pageModule.default({
    params: Promise.resolve(record.params ?? {}),
  });
  return renderToStaticMarkup(element);
}

describe("admin route inventory", () => {
  it("publishes every intended admin page", () => {
    for (const { route } of inventory) {
      expect(statSync(pageFile(route)).isFile(), route).toBe(true);
    }
  });

  it("accounts for every published page", () => {
    const published = walk(app)
      .filter((path) => path.endsWith(`${sep}page.tsx`))
      .map((path) => (routeOf(path) === "/" ? "/" : routeOf(path)))
      .filter((route) => route !== "/sign-in");
    expect(published.sort()).toEqual(inventory.map((r) => r.route).sort());
  });
});

describe("data source selection", () => {
  it.each(inventory.filter((record) => record.status !== "live"))(
    "$route selects its sample data through a demo composition",
    ({ route }) => {
      const source = readFileSync(pageFile(route), "utf8");
      const featureImports = [
        ...source.matchAll(/from\s+"(@\/(?:features|app)[^"]*|\.[^"]*)"/g),
      ].map((match) => match[1]!);
      expect(featureImports.length, route).toBeGreaterThan(0);
      for (const specifier of featureImports) {
        expect(specifier, route).toMatch(/-demo$/);
      }
    },
  );

  it.each(inventory.filter((record) => record.status === "live"))(
    "$route stays on its live composition",
    ({ route }) => {
      const source = readFileSync(pageFile(route), "utf8");
      expect(source, route).toMatch(/-live"/);
      expect(source, route).not.toMatch(/-demo"|demo-data|DemoDataScope/);
    },
  );

  it("renders a DemoDataScope from every demo composition", () => {
    const compositions = demoModules.filter((path) => /-demo\.tsx$/.test(path));
    expect(compositions.length).toBeGreaterThanOrEqual(5);
    for (const file of compositions) {
      expect(readFileSync(file, "utf8"), file).toMatch(/<DemoDataScope\b/);
    }
  });
});

describe("rendered integration status", () => {
  const fetchSpy = vi.fn(() => {
    throw new Error("Demo pages must not request anything.");
  });
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchSpy);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchSpy.mockClear();
  });

  it.each(inventory.filter((record) => record.status === "demo"))(
    "$route shows the demo indicator beside its title",
    async (record) => {
      const markup = await renderRoute(record);
      expect(markup).toContain('data-data-source="demo"');
      expect(markup).toContain(DEMO_LABEL);
      expect(markup).not.toContain(PARTIAL_LABEL);
      // The indicator is inside the title row, right after the h1.
      expect(markup).toMatch(
        /<\/h1>(?:<\/div>)?(?:<span[^>]*>)?<button[^>]*data-integration-status="demo"/,
      );
      if (record.sensitive) {
        expect(markup, record.route).toContain("data-sample-data-notice");
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    },
    RENDER_TIMEOUT_MS,
  );

  it.each([["/roles/[roleId]", { roleId: "not-a-role" }, "Role"]] as const)(
    "%s shows not found for an unknown id without calling an API",
    async (route, params, label) => {
      const markup = await renderRoute({ params, route, status: "demo" });
      expect(markup).toMatch(new RegExp(`${label} not found`, "i"));
      expect(markup).toContain('data-data-source="demo"');
      expect(fetchSpy).not.toHaveBeenCalled();
    },
    RENDER_TIMEOUT_MS,
  );
});

describe("financial documents", () => {
  const invoices = join(src, "features", "admin-invoices");
  const live = readFileSync(join(invoices, "admin-invoices-live.tsx"), "utf8");

  it("prints live invoices and receipts without the sample watermark", () => {
    expect(live).not.toMatch(/SAMPLE|watermark=/);
    for (const file of productionFiles.filter((path) =>
      path.startsWith(invoices),
    )) {
      expect(readFileSync(file, "utf8"), file).not.toContain(
        "NOT A VALID INVOICE OR RECEIPT",
      );
    }
  });

  it("keeps the sample watermark in isolated preview fixtures only", () => {
    expect(
      readFileSync(join(invoices, "invoices-preview.fixtures.ts"), "utf8"),
    ).toContain("SAMPLE — NOT A VALID INVOICE OR RECEIPT");
  });

  it("reads documents only through the authenticated query hooks", () => {
    expect(live).toContain("@template/api-react/admin-financial-documents");
    expect(live).not.toMatch(
      /(?<![\w.])fetch\(|["'`]\/api\/|@template\/api-client\/server/,
    );
  });
});

describe("demo modules", () => {
  it("exist for every demo route", () => {
    expect(demoModules.length).toBeGreaterThan(0);
  });

  it("call no API client, hook, BFF route, server code or fetch", () => {
    for (const file of demoModules) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(
        /@template\/api-(client|react)|@\/lib\/|server-only|fetch\(|["'`]\/api\/|process\.env/,
      );
    }
  });

  it("never link sample ids into live detail routes", () => {
    for (const file of demoModules) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(
        /[`"']\/(users|payments|kyc)\/\$?\{?/,
      );
    }
  });

  it("use only reserved example domains for sample emails", () => {
    for (const file of demoModules) {
      for (const [email] of readFileSync(file, "utf8").matchAll(
        /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
      )) {
        expect(email, file).toMatch(/@example\.(com|test|invalid)$/);
      }
    }
  });
});

describe("live modules", () => {
  it("never import or fall back to sample data", () => {
    expect(liveModules.length).toBeGreaterThan(0);
    for (const file of liveModules) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(
        /-demo(-data)?["']|admin-demo-shared|DemoDataScope|preview\.fixtures/,
      );
    }
  });
});

describe("preview fixtures", () => {
  it("are never imported by production modules", () => {
    for (const file of productionFiles) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(
        /from\s+["'][^"']*preview\.fixtures["']/,
      );
    }
  });
});

describe("authentication", () => {
  const proxy = readFileSync(join(src, "proxy.ts"), "utf8");
  const matcher = /matcher:\s*\[\s*"([^"]+)"/.exec(proxy)?.[1];

  it("admits only the sign-in page without a session", () => {
    expect(proxy).toContain('const SIGN_IN_PATH = "/sign-in";');
    expect(proxy.match(/return NextResponse\.next\(\);/g)).toHaveLength(2);
    expect(proxy).toMatch(
      /if \(request\.nextUrl\.pathname === SIGN_IN_PATH\) \{\s*return NextResponse\.next\(\);/,
    );
    expect(proxy).toContain("isAdminPortalAccessToken(accessToken)");
    expect(proxy).toContain("isAdminPortalAccessToken(session.accessToken)");
  });

  it.each(inventory)("runs the admin proxy for $route", ({ params, route }) => {
    expect(matcher).toBeDefined();
    const path = route.replace(
      /\[(\w+)\]/g,
      (_, name: string) => params?.[name] ?? "sample-id",
    );
    expect(new RegExp(`^${matcher}$`).test(path), path).toBe(true);
  });
});
